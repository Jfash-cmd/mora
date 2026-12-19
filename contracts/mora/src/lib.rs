//! Mora: payments with an undo window.
//!
//! A sender pays through this contract and picks a window of up to 24 hours.
//! While the window is open the contract holds the funds: the sender can undo
//! (the full amount goes back to them) or make the payment final early, and
//! the recipient can acknowledge it. When the window closes, anyone can call
//! `finalize`, which delivers the payment, so funds never get stuck.
//!
//! Safety properties, all enforced here:
//! - The recipient cannot spend a pending payment, and `is_final` tells a
//!   checkout whether it may treat the payment as received.
//! - The window is fixed when the payment is sent and can never be extended.
//! - Undo is one-shot, for the full amount, and only back to the sender.
//! - Accounts can opt into final-only mode; payments to them have no window.
//! - There is no admin and no upgrade function: nobody, including the
//!   deployer, can move funds held by the contract.
#![no_std]

mod events;
mod types;

use soroban_sdk::{contract, contractimpl, panic_with_error, token::TokenClient, Address, Env};

pub use events::{Acknowledged, FinalOnlySet, Finalized, Returned, Sent, Undone};
pub use types::{DataKey, Error, ExpiryRule, Payment, Status, MAX_WINDOW_SECS};

/// About one day of ledgers at a 5 second close time. Faster ledgers only make
/// the real-time TTLs below shorter, and they stay above the 24 h window.
const DAY_IN_LEDGERS: u32 = 17_280;
/// A payment record outlives its longest possible window by several days, so
/// a pending payment can always be settled. Rent is paid by whoever writes it,
/// so these stay short; an archived record can still be restored and read.
const PAYMENT_TTL_THRESHOLD: u32 = DAY_IN_LEDGERS;
const PAYMENT_TTL_EXTEND_TO: u32 = 7 * DAY_IN_LEDGERS;
/// Bump the contract instance in small steps so no single user pays for a long
/// extension. The deployer extends it further out of band (see the README).
const INSTANCE_TTL_THRESHOLD: u32 = DAY_IN_LEDGERS;
const INSTANCE_TTL_EXTEND_TO: u32 = 7 * DAY_IN_LEDGERS;

#[contract]
pub struct Mora;

#[contractimpl]
impl Mora {
    /// Send `amount` of `token` from `from` to `to`, held for `window_secs`
    /// seconds before it becomes final. Returns the payment id.
    ///
    /// A zero window, or a recipient in final-only mode, delivers at once.
    pub fn send(
        env: Env,
        from: Address,
        to: Address,
        token: Address,
        amount: i128,
        window_secs: u64,
        expiry: ExpiryRule,
    ) -> u64 {
        from.require_auth();
        if amount <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        if window_secs > MAX_WINDOW_SECS {
            panic_with_error!(&env, Error::WindowTooLong);
        }
        if from == to {
            panic_with_error!(&env, Error::SelfPayment);
        }

        let now = env.ledger().timestamp();
        let id = next_id(&env);
        let token_client = TokenClient::new(&env, &token);
        let immediate = window_secs == 0 || Self::is_final_only(env.clone(), to.clone());

        let mut payment = Payment {
            from: from.clone(),
            to: to.clone(),
            token: token.clone(),
            amount,
            sent_at: now,
            finalize_at: now,
            expiry,
            acknowledged: false,
            status: Status::Pending,
            settled_at: 0,
        };

        if immediate {
            // No window: pay the recipient directly. A failure here (no
            // trustline, for example) fails the whole send, which is what the
            // sender wants to see before any money moves.
            token_client.transfer(&from, &to, &amount);
            payment.status = Status::Final;
            payment.settled_at = now;
        } else {
            // The borrow is kept so this source builds to the exact wasm that is
            // deployed on testnet (hash 1ea06804…).
            #[allow(clippy::needless_borrows_for_generic_args)]
            token_client.transfer(&from, &env.current_contract_address(), &amount);
            payment.finalize_at = now + window_secs;
        }

        save_payment(&env, id, &payment);
        Sent { id, from, to, token, amount, finalize_at: payment.finalize_at }.publish(&env);
        if immediate {
            Finalized { id, early: false }.publish(&env);
        }
        id
    }

    /// Undo a pending payment while its window is open. The full amount goes
    /// back to the sender. Only the sender can undo.
    pub fn undo(env: Env, id: u64) {
        let mut payment = load_payment(&env, id);
        payment.from.require_auth();
        require_pending(&env, &payment);
        if env.ledger().timestamp() >= payment.finalize_at {
            panic_with_error!(&env, Error::WindowClosed);
        }

        payment.status = Status::Undone;
        payment.settled_at = env.ledger().timestamp();
        save_payment(&env, id, &payment);
        pay_out(&env, &payment, &payment.from);
        Undone { id }.publish(&env);
    }

    /// The sender makes a pending payment final now, without waiting for the
    /// window to close ("looks right").
    pub fn confirm(env: Env, id: u64) {
        let mut payment = load_payment(&env, id);
        payment.from.require_auth();
        require_pending(&env, &payment);

        payment.status = Status::Final;
        payment.settled_at = env.ledger().timestamp();
        save_payment(&env, id, &payment);
        pay_out(&env, &payment, &payment.to);
        Finalized { id, early: true }.publish(&env);
    }

    /// The recipient confirms a pending payment reached the right person.
    /// This does not release the funds early; it lets a
    /// `ReturnUnlessAcknowledged` payment be delivered at the deadline.
    pub fn acknowledge(env: Env, id: u64) {
        let mut payment = load_payment(&env, id);
        payment.to.require_auth();
        require_pending(&env, &payment);
        if payment.acknowledged {
            return;
        }

        payment.acknowledged = true;
        save_payment(&env, id, &payment);
        Acknowledged { id }.publish(&env);
    }

    /// Settle a pending payment once its window has closed. Anyone can call
    /// this, so funds never depend on the sender or recipient showing up.
    ///
    /// The payment goes to the recipient, unless it was sent with
    /// `ReturnUnlessAcknowledged` and never acknowledged, or the recipient
    /// cannot receive the token; in those cases it goes back to the sender.
    /// Returns the resulting status.
    pub fn finalize(env: Env, id: u64) -> Status {
        let mut payment = load_payment(&env, id);
        require_pending(&env, &payment);
        let now = env.ledger().timestamp();
        if now < payment.finalize_at {
            panic_with_error!(&env, Error::WindowOpen);
        }

        let deliver = payment.expiry == ExpiryRule::Release || payment.acknowledged;
        let token_client = TokenClient::new(&env, &payment.token);
        let delivered = deliver
            && matches!(
                token_client.try_transfer(
                    &env.current_contract_address(),
                    &payment.to,
                    &payment.amount,
                ),
                Ok(Ok(()))
            );

        payment.settled_at = now;
        if delivered {
            payment.status = Status::Final;
            save_payment(&env, id, &payment);
            Finalized { id, early: false }.publish(&env);
        } else {
            payment.status = Status::Returned;
            save_payment(&env, id, &payment);
            pay_out(&env, &payment, &payment.from);
            Returned { id, undeliverable: deliver }.publish(&env);
        }
        payment.status
    }

    /// Turn final-only mode on or off for `account`. Payments to a final-only
    /// account are delivered at once, so a buyer can never undo them. Meant
    /// for merchants and checkouts.
    pub fn set_final_only(env: Env, account: Address, enabled: bool) {
        account.require_auth();
        let key = DataKey::FinalOnly(account.clone());
        if enabled {
            env.storage().persistent().set(&key, &true);
            env.storage().persistent().extend_ttl(&key, PAYMENT_TTL_THRESHOLD, PAYMENT_TTL_EXTEND_TO);
        } else {
            env.storage().persistent().remove(&key);
        }
        FinalOnlySet { account, enabled }.publish(&env);
    }

    pub fn is_final_only(env: Env, account: Address) -> bool {
        env.storage().persistent().get(&DataKey::FinalOnly(account)).unwrap_or(false)
    }

    pub fn get_payment(env: Env, id: u64) -> Payment {
        load_payment(&env, id)
    }

    /// True once the recipient has the funds for good. A checkout should
    /// release goods only when this is true.
    pub fn is_final(env: Env, id: u64) -> bool {
        load_payment(&env, id).status == Status::Final
    }

    /// Number of payments sent so far. Ids run from 0 to `payment_count - 1`.
    pub fn payment_count(env: Env) -> u64 {
        env.storage().instance().get(&DataKey::NextId).unwrap_or(0)
    }
}

fn next_id(env: &Env) -> u64 {
    let storage = env.storage().instance();
    let id: u64 = storage.get(&DataKey::NextId).unwrap_or(0);
    storage.set(&DataKey::NextId, &(id + 1));
    storage.extend_ttl(INSTANCE_TTL_THRESHOLD, INSTANCE_TTL_EXTEND_TO);
    id
}

fn load_payment(env: &Env, id: u64) -> Payment {
    env.storage()
        .persistent()
        .get(&DataKey::Payment(id))
        .unwrap_or_else(|| panic_with_error!(env, Error::NotFound))
}

fn save_payment(env: &Env, id: u64, payment: &Payment) {
    let key = DataKey::Payment(id);
    env.storage().persistent().set(&key, payment);
    env.storage().persistent().extend_ttl(&key, PAYMENT_TTL_THRESHOLD, PAYMENT_TTL_EXTEND_TO);
}

fn require_pending(env: &Env, payment: &Payment) {
    if payment.status != Status::Pending {
        panic_with_error!(env, Error::NotPending);
    }
}

/// Move a held payment's full amount out of the contract to `to`.
fn pay_out(env: &Env, payment: &Payment, to: &Address) {
    TokenClient::new(env, &payment.token).transfer(
        &env.current_contract_address(),
        to,
        &payment.amount,
    );
}

#[cfg(test)]
mod test;
