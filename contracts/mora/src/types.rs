use soroban_sdk::{contracterror, contracttype, Address};

/// The longest undo window a sender may choose: 24 hours.
pub const MAX_WINDOW_SECS: u64 = 24 * 60 * 60;

/// Where a payment stands. Only `Pending` can change; every other state is final.
#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Status {
    /// Held by the contract while the undo window is open.
    Pending = 0,
    /// Delivered to the recipient. Cannot be undone.
    Final = 1,
    /// Undone by the sender inside the window; the full amount went back.
    Undone = 2,
    /// Sent back to the sender at the deadline, either because the recipient
    /// could not receive it or because a `ReturnUnlessAcknowledged` payment
    /// was never acknowledged.
    Returned = 3,
}

/// What happens when the window closes on a payment that is still pending.
#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ExpiryRule {
    /// Deliver to the recipient (the default).
    Release = 0,
    /// Deliver only if the recipient acknowledged the payment; otherwise
    /// return it to the sender. Meant for high-risk sends.
    ReturnUnlessAcknowledged = 1,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Payment {
    pub from: Address,
    pub to: Address,
    pub token: Address,
    pub amount: i128,
    /// Ledger time the payment was sent, in seconds.
    pub sent_at: u64,
    /// Ledger time the undo window closes, in seconds. Equal to `sent_at`
    /// for payments that were final on arrival.
    pub finalize_at: u64,
    pub expiry: ExpiryRule,
    /// Set when the recipient confirms the payment reached the right person.
    pub acknowledged: bool,
    pub status: Status,
    /// Ledger time the payment reached a terminal status, or 0 while pending.
    pub settled_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    /// Next payment id (instance storage).
    NextId,
    /// A payment by id (persistent storage).
    Payment(u64),
    /// Accounts that accept final payments only (persistent storage).
    FinalOnly(Address),
}

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// The amount must be greater than zero.
    InvalidAmount = 1,
    /// The window is longer than `MAX_WINDOW_SECS`.
    WindowTooLong = 2,
    /// No payment has this id.
    NotFound = 3,
    /// The payment is no longer pending.
    NotPending = 4,
    /// The undo window has already closed.
    WindowClosed = 5,
    /// The undo window is still open, so the payment cannot be settled yet.
    WindowOpen = 6,
    /// Sender and recipient are the same account.
    SelfPayment = 7,
}
