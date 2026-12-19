#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{Address as _, AuthorizedFunction, IssuerFlags, Ledger},
    token::{StellarAssetClient, TokenClient},
    Address, Env, IntoVal, Symbol,
};

const START: u64 = 1_000_000;
const MINUTE: u64 = 60;

/// The SDK error a contract call fails with for one of Mora's errors.
fn ce(e: Error) -> soroban_sdk::Error {
    soroban_sdk::Error::from_contract_error(e as u32)
}

struct Setup<'a> {
    env: Env,
    mora: MoraClient<'a>,
    token: TokenClient<'a>,
    asset_admin: StellarAssetClient<'a>,
    alice: Address,
    bob: Address,
}

fn setup<'a>() -> Setup<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(START);

    let issuer = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(issuer);
    // Lets a test revoke the recipient's authorization, like a lost trustline.
    sac.issuer().set_flag(IssuerFlags::RevocableFlag);
    let token = TokenClient::new(&env, &sac.address());
    let asset_admin = StellarAssetClient::new(&env, &sac.address());

    let alice = Address::generate(&env);
    let bob = Address::generate(&env);
    asset_admin.mint(&alice, &1_000);

    let mora = MoraClient::new(&env, &env.register(Mora, ()));
    Setup { env, mora, token, asset_admin, alice, bob }
}

impl Setup<'_> {
    fn send(&self, amount: i128, window: u64, expiry: ExpiryRule) -> u64 {
        self.mora.send(&self.alice, &self.bob, &self.token.address, &amount, &window, &expiry)
    }

    fn advance(&self, secs: u64) {
        let now = self.env.ledger().timestamp();
        self.env.ledger().set_timestamp(now + secs);
    }

    fn balances(&self) -> (i128, i128, i128) {
        (
            self.token.balance(&self.alice),
            self.token.balance(&self.bob),
            self.token.balance(&self.mora.address),
        )
    }
}

#[test]
fn send_holds_funds_until_final() {
    let s = setup();
    let id = s.send(100, 10 * MINUTE, ExpiryRule::Release);

    assert_eq!(id, 0);
    assert_eq!(s.balances(), (900, 0, 100), "recipient cannot touch a pending payment");
    let p = s.mora.get_payment(&id);
    assert_eq!(p.status, Status::Pending);
    assert_eq!(p.finalize_at, START + 10 * MINUTE);
    assert!(!s.mora.is_final(&id));
    assert_eq!(s.mora.payment_count(), 1);
}

#[test]
fn send_requires_sender_auth() {
    let s = setup();
    let id = s.send(100, MINUTE, ExpiryRule::Release);
    let auths = s.env.auths();
    assert_eq!(auths[0].0, s.alice);
    assert_eq!(
        auths[0].1.function,
        AuthorizedFunction::Contract((
            s.mora.address.clone(),
            Symbol::new(&s.env, "send"),
            (
                s.alice.clone(),
                s.bob.clone(),
                s.token.address.clone(),
                100_i128,
                MINUTE,
                ExpiryRule::Release
            )
                .into_val(&s.env),
        ))
    );
    assert_eq!(id, 0);
}

#[test]
fn undo_returns_full_amount_to_sender() {
    let s = setup();
    let id = s.send(100, 10 * MINUTE, ExpiryRule::Release);
    s.advance(5 * MINUTE);

    s.mora.undo(&id);
    assert_eq!(s.env.auths()[0].0, s.alice, "only the sender can undo");

    assert_eq!(s.balances(), (1_000, 0, 0));
    let p = s.mora.get_payment(&id);
    assert_eq!(p.status, Status::Undone);
    assert_eq!(p.settled_at, START + 5 * MINUTE);
}

#[test]
fn undo_is_one_shot() {
    let s = setup();
    let id = s.send(100, 10 * MINUTE, ExpiryRule::Release);
    s.mora.undo(&id);
    assert_eq!(s.mora.try_undo(&id), Err(Ok(ce(Error::NotPending))));
    assert_eq!(s.mora.try_finalize(&id), Err(Ok(ce(Error::NotPending))));
}

#[test]
fn undo_fails_once_window_closes() {
    let s = setup();
    let id = s.send(100, 10 * MINUTE, ExpiryRule::Release);
    s.advance(10 * MINUTE);
    assert_eq!(s.mora.try_undo(&id), Err(Ok(ce(Error::WindowClosed))));
}

#[test]
fn finalize_waits_for_the_deadline_then_delivers() {
    let s = setup();
    let id = s.send(100, 10 * MINUTE, ExpiryRule::Release);

    s.advance(10 * MINUTE - 1);
    assert_eq!(s.mora.try_finalize(&id), Err(Ok(ce(Error::WindowOpen))));

    s.advance(1);
    assert_eq!(s.mora.finalize(&id), Status::Final);
    assert_eq!(s.balances(), (900, 100, 0));
    assert!(s.mora.is_final(&id));
    assert_eq!(s.mora.try_undo(&id), Err(Ok(ce(Error::NotPending))));
}

#[test]
fn finalize_needs_no_auth() {
    let s = setup();
    let id = s.send(100, MINUTE, ExpiryRule::Release);
    s.advance(MINUTE);
    s.mora.finalize(&id);
    assert!(s.env.auths().is_empty(), "anyone, such as a keeper, can finalize");
}

#[test]
fn confirm_makes_payment_final_early() {
    let s = setup();
    let id = s.send(100, 24 * 60 * MINUTE, ExpiryRule::Release);
    s.mora.confirm(&id);
    assert_eq!(s.env.auths()[0].0, s.alice, "only the sender can make it final");

    assert_eq!(s.balances(), (900, 100, 0));
    assert!(s.mora.is_final(&id));
    assert_eq!(s.mora.try_undo(&id), Err(Ok(ce(Error::NotPending))));
}

#[test]
fn zero_window_delivers_at_once() {
    let s = setup();
    let id = s.send(100, 0, ExpiryRule::Release);
    assert_eq!(s.balances(), (900, 100, 0));
    assert!(s.mora.is_final(&id));
    assert_eq!(s.mora.get_payment(&id).finalize_at, START);
}

#[test]
fn final_only_recipient_gets_paid_with_no_window() {
    let s = setup();
    s.mora.set_final_only(&s.bob, &true);
    assert!(s.mora.is_final_only(&s.bob));

    let id = s.send(100, 24 * 60 * MINUTE, ExpiryRule::ReturnUnlessAcknowledged);
    assert_eq!(s.balances(), (900, 100, 0));
    assert!(s.mora.is_final(&id), "a sender can never undo a deposit to a final-only exchange");
    assert_eq!(s.mora.try_undo(&id), Err(Ok(ce(Error::NotPending))));

    s.mora.set_final_only(&s.bob, &false);
    assert!(!s.mora.is_final_only(&s.bob));
}

#[test]
fn set_final_only_requires_the_account_itself() {
    let s = setup();
    s.mora.set_final_only(&s.bob, &true);
    assert_eq!(s.env.auths()[0].0, s.bob);
}

#[test]
fn unacknowledged_caution_payment_returns_to_sender() {
    let s = setup();
    let id = s.send(100, 60 * MINUTE, ExpiryRule::ReturnUnlessAcknowledged);
    s.advance(60 * MINUTE);

    assert_eq!(s.mora.finalize(&id), Status::Returned);
    assert_eq!(s.balances(), (1_000, 0, 0));
    assert!(!s.mora.is_final(&id));
}

#[test]
fn acknowledged_caution_payment_is_delivered() {
    let s = setup();
    let id = s.send(100, 60 * MINUTE, ExpiryRule::ReturnUnlessAcknowledged);
    s.mora.acknowledge(&id);
    assert_eq!(s.env.auths()[0].0, s.bob, "only the recipient can acknowledge");
    assert!(s.mora.get_payment(&id).acknowledged);
    assert_eq!(s.balances(), (900, 0, 100), "acknowledging does not release funds early");

    s.advance(60 * MINUTE);
    assert_eq!(s.mora.finalize(&id), Status::Final);
    assert_eq!(s.balances(), (900, 100, 0));
}

#[test]
fn sender_can_still_undo_after_acknowledgement() {
    let s = setup();
    let id = s.send(100, 60 * MINUTE, ExpiryRule::ReturnUnlessAcknowledged);
    s.mora.acknowledge(&id);
    s.mora.undo(&id);
    assert_eq!(s.balances(), (1_000, 0, 0));
}

#[test]
fn undeliverable_payment_returns_instead_of_sticking() {
    let s = setup();
    let id = s.send(100, MINUTE, ExpiryRule::Release);
    // The recipient can no longer hold the asset (like a removed trustline).
    s.asset_admin.set_authorized(&s.bob, &false);
    s.advance(MINUTE);

    assert_eq!(s.mora.finalize(&id), Status::Returned);
    assert_eq!(s.balances(), (1_000, 0, 0));
}

#[test]
fn rejects_bad_input() {
    let s = setup();
    let t = &s.token.address;
    let r = ExpiryRule::Release;
    assert_eq!(s.mora.try_send(&s.alice, &s.bob, t, &0, &MINUTE, &r), Err(Ok(ce(Error::InvalidAmount))));
    assert_eq!(s.mora.try_send(&s.alice, &s.bob, t, &-5, &MINUTE, &r), Err(Ok(ce(Error::InvalidAmount))));
    assert_eq!(
        s.mora.try_send(&s.alice, &s.bob, t, &10, &(MAX_WINDOW_SECS + 1), &r),
        Err(Ok(ce(Error::WindowTooLong)))
    );
    assert_eq!(s.mora.try_send(&s.alice, &s.alice, t, &10, &MINUTE, &r), Err(Ok(ce(Error::SelfPayment))));
    assert_eq!(s.mora.try_get_payment(&42), Err(Ok(ce(Error::NotFound))));
    assert_eq!(s.balances(), (1_000, 0, 0));
}

#[test]
fn max_window_is_allowed() {
    let s = setup();
    let id = s.send(100, MAX_WINDOW_SECS, ExpiryRule::Release);
    assert_eq!(s.mora.get_payment(&id).finalize_at, START + MAX_WINDOW_SECS);
}

#[test]
fn payments_are_independent() {
    let s = setup();
    let a = s.send(100, MINUTE, ExpiryRule::Release);
    let b = s.send(200, 10 * MINUTE, ExpiryRule::Release);
    s.mora.undo(&b);
    s.advance(MINUTE);
    s.mora.finalize(&a);
    assert_eq!(s.balances(), (900, 100, 0));
    assert_eq!(s.mora.payment_count(), 2);
}
