use super::models::{OrderStatus, UserRole};

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TransitionError {
    InvalidTransition { from: String, to: String },
    UnauthorizedRole { role: String, to: String },
}

impl std::fmt::Display for TransitionError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::InvalidTransition { from, to } => {
                write!(f, "Invalid order status transition from {from} to {to}")
            }
            Self::UnauthorizedRole { role, to } => {
                write!(f, "Role {role} is not authorized to transition order to {to}")
            }
        }
    }
}

/// Validates whether `actor_role` can transition an order from `from` to `to`.
pub fn validate_order_transition(
    from: &OrderStatus,
    to: &OrderStatus,
    actor_role: &UserRole,
) -> Result<(), TransitionError> {
    if from == to {
        return Err(TransitionError::InvalidTransition {
            from: from.as_str().to_string(),
            to: to.as_str().to_string(),
        });
    }

    // Terminal states cannot transition further
    if matches!(from, OrderStatus::Delivered | OrderStatus::Cancelled) {
        return Err(TransitionError::InvalidTransition {
            from: from.as_str().to_string(),
            to: to.as_str().to_string(),
        });
    }

    // Cancellation rules
    if *to == OrderStatus::Cancelled {
        return match actor_role {
            UserRole::Customer => {
                if matches!(from, OrderStatus::Pending | OrderStatus::Confirmed) {
                    Ok(())
                } else {
                    Err(TransitionError::InvalidTransition {
                        from: from.as_str().to_string(),
                        to: to.as_str().to_string(),
                    })
                }
            }
            UserRole::RestaurantOwner | UserRole::RestaurantStaff => {
                if matches!(from, OrderStatus::Pending | OrderStatus::Confirmed | OrderStatus::Preparing) {
                    Ok(())
                } else {
                    Err(TransitionError::InvalidTransition {
                        from: from.as_str().to_string(),
                        to: to.as_str().to_string(),
                    })
                }
            }
            r if r.is_admin() => Ok(()),
            _ => Err(TransitionError::UnauthorizedRole {
                role: actor_role.as_str().to_string(),
                to: to.as_str().to_string(),
            }),
        };
    }

    let valid_step = matches!(
        (from, to),
        (OrderStatus::Pending, OrderStatus::Confirmed)
            | (OrderStatus::Confirmed, OrderStatus::Preparing)
            | (OrderStatus::Preparing, OrderStatus::ReadyForPickup)
            | (OrderStatus::Preparing, OrderStatus::RiderAssigned)
            | (OrderStatus::ReadyForPickup, OrderStatus::RiderAssigned)
            | (OrderStatus::RiderAssigned, OrderStatus::PickedUp)
            | (OrderStatus::PickedUp, OrderStatus::OutForDelivery)
            | (OrderStatus::OutForDelivery, OrderStatus::Delivered)
    );

    if !valid_step {
        return Err(TransitionError::InvalidTransition {
            from: from.as_str().to_string(),
            to: to.as_str().to_string(),
        });
    }

    let allowed = match to {
        OrderStatus::Confirmed | OrderStatus::Preparing | OrderStatus::ReadyForPickup => {
            actor_role.is_restaurant() || actor_role.is_admin()
        }
        OrderStatus::RiderAssigned => {
            *actor_role == UserRole::Rider || actor_role.is_admin()
        }
        OrderStatus::PickedUp | OrderStatus::OutForDelivery | OrderStatus::Delivered => {
            *actor_role == UserRole::Rider || actor_role.is_admin()
        }
        OrderStatus::Pending | OrderStatus::Cancelled => actor_role.is_admin(),
    };

    if !allowed {
        return Err(TransitionError::UnauthorizedRole {
            role: actor_role.as_str().to_string(),
            to: to.as_str().to_string(),
        });
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_happy_path_lifecycle() {
        assert!(validate_order_transition(&OrderStatus::Pending, &OrderStatus::Confirmed, &UserRole::RestaurantOwner).is_ok());
        assert!(validate_order_transition(&OrderStatus::Confirmed, &OrderStatus::Preparing, &UserRole::RestaurantStaff).is_ok());
        assert!(validate_order_transition(&OrderStatus::Preparing, &OrderStatus::ReadyForPickup, &UserRole::RestaurantOwner).is_ok());
        assert!(validate_order_transition(&OrderStatus::ReadyForPickup, &OrderStatus::RiderAssigned, &UserRole::Rider).is_ok());
        assert!(validate_order_transition(&OrderStatus::RiderAssigned, &OrderStatus::PickedUp, &UserRole::Rider).is_ok());
        assert!(validate_order_transition(&OrderStatus::PickedUp, &OrderStatus::OutForDelivery, &UserRole::Rider).is_ok());
        assert!(validate_order_transition(&OrderStatus::OutForDelivery, &OrderStatus::Delivered, &UserRole::Rider).is_ok());
    }

    #[test]
    fn test_customer_cannot_confirm_or_deliver() {
        assert!(validate_order_transition(&OrderStatus::Pending, &OrderStatus::Confirmed, &UserRole::Customer).is_err());
        assert!(validate_order_transition(&OrderStatus::OutForDelivery, &OrderStatus::Delivered, &UserRole::Customer).is_err());
    }

    #[test]
    fn test_customer_can_cancel_only_pending_or_confirmed() {
        assert!(validate_order_transition(&OrderStatus::Pending, &OrderStatus::Cancelled, &UserRole::Customer).is_ok());
        assert!(validate_order_transition(&OrderStatus::Confirmed, &OrderStatus::Cancelled, &UserRole::Customer).is_ok());
        assert!(validate_order_transition(&OrderStatus::Preparing, &OrderStatus::Cancelled, &UserRole::Customer).is_err());
    }

    #[test]
    fn test_terminal_states_locked() {
        assert!(validate_order_transition(&OrderStatus::Delivered, &OrderStatus::Cancelled, &UserRole::SuperAdmin).is_err());
        assert!(validate_order_transition(&OrderStatus::Cancelled, &OrderStatus::Confirmed, &UserRole::SuperAdmin).is_err());
    }
}
