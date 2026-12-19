use soroban_sdk::{contractevent, Address};

/// A payment entered the contract. `finalize_at == sent_at` means it was
/// delivered at once (zero window or a final-only recipient).
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Sent {
    #[topic]
    pub id: u64,
    #[topic]
    pub from: Address,
    #[topic]
    pub to: Address,
    pub token: Address,
    pub amount: i128,
    pub finalize_at: u64,
}

/// The sender undid a pending payment; the full amount went back to them.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Undone {
    #[topic]
    pub id: u64,
}

/// A payment was delivered to its recipient. `early` is true when the sender
/// made it final before the window closed.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Finalized {
    #[topic]
    pub id: u64,
    pub early: bool,
}

/// A payment went back to its sender at the deadline.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Returned {
    #[topic]
    pub id: u64,
    /// True when the recipient could not receive the token (for example, no
    /// trustline); false when an unacknowledged payment expired.
    pub undeliverable: bool,
}

/// The recipient confirmed a pending payment reached the right person.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Acknowledged {
    #[topic]
    pub id: u64,
}

/// An account turned final-only mode on or off.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct FinalOnlySet {
    #[topic]
    pub account: Address,
    pub enabled: bool,
}
