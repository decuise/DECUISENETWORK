use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PricedLineItem {
    pub menu_item_id: String,
    pub name: String,
    pub variant_id: Option<String>,
    pub variant_name: Option<String>,
    pub addons: Vec<PricedAddon>,
    pub quantity: i64,
    pub unit_price_minor: i64,
    pub line_total_minor: i64,
    pub instructions: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PricedAddon {
    pub id: String,
    pub name: String,
    pub price_minor: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CouponSpec {
    pub code: String,
    pub discount_type: String, // "PERCENTAGE" | "FIXED_MINOR"
    pub discount_value: i64,
    pub min_order_minor: i64,
    pub max_discount_minor: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrderTotals {
    pub subtotal_minor: i64,
    pub restaurant_charges_minor: i64,
    pub delivery_fee_minor: i64,
    pub platform_fee_minor: i64,
    pub tax_minor: i64,
    pub discount_minor: i64,
    pub total_minor: i64,
}

/// Computes authoritative order totals in integer minor currency units.
/// Uses half-up rounding for basis-point tax/percentage calculations.
pub fn calculate_order_totals(
    items: &[PricedLineItem],
    restaurant_charges_minor: i64,
    delivery_fee_minor: i64,
    platform_fee_minor: i64,
    tax_bps: i64,
    coupon: Option<&CouponSpec>,
) -> OrderTotals {
    let subtotal_minor: i64 = items.iter().map(|i| i.line_total_minor).sum();

    let mut discount_minor: i64 = 0;
    if let Some(c) = coupon {
        if subtotal_minor >= c.min_order_minor {
            discount_minor = match c.discount_type.as_str() {
                "PERCENTAGE" => {
                    let raw = (subtotal_minor * c.discount_value + 5000) / 10000;
                    if let Some(cap) = c.max_discount_minor {
                        raw.min(cap)
                    } else {
                        raw
                    }
                }
                "FIXED_MINOR" => c.discount_value.min(subtotal_minor),
                _ => 0,
            };
        }
    }

    let taxable_base = (subtotal_minor - discount_minor).max(0) + restaurant_charges_minor;
    let tax_minor = (taxable_base * tax_bps + 5000) / 10000;
    let total_minor = (subtotal_minor + restaurant_charges_minor + delivery_fee_minor + platform_fee_minor + tax_minor - discount_minor).max(0);

    OrderTotals {
        subtotal_minor,
        restaurant_charges_minor,
        delivery_fee_minor,
        platform_fee_minor,
        tax_minor,
        discount_minor,
        total_minor,
    }
}

/// Computes restaurant commission and net payout in minor units.
pub fn calculate_restaurant_settlement(gross_sales_minor: i64, commission_bps: i64) -> (i64, i64) {
    let commission_minor = (gross_sales_minor * commission_bps + 5000) / 10000;
    let net_payout_minor = (gross_sales_minor - commission_minor).max(0);
    (commission_minor, net_payout_minor)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum RecipeCommissionTier {
    Low,     // 1-100 monthly orders -> 8% (800 bps)
    Average, // 101-599 (100-500) monthly orders -> 10% (1000 bps)
    Highest, // 600+ (600-1000) monthly orders -> 12% (1200 bps)
}

impl RecipeCommissionTier {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Low => "LOW",
            Self::Average => "AVERAGE",
            Self::Highest => "HIGHEST",
        }
    }

    pub fn bps(&self) -> i64 {
        match self {
            Self::Low => 800,
            Self::Average => 1000,
            Self::Highest => 1200,
        }
    }
}

/// Resolves the 3-level recipe commission tier from monthly recipe order volume.
/// - 600+ orders/month -> HIGHEST (12% / 1200 bps)
/// - 101..=599 orders/month -> AVERAGE (10% / 1000 bps)
/// - 0..=100 orders/month -> LOW (8% / 800 bps)
pub fn recipe_commission_tier(monthly_orders: i64) -> (RecipeCommissionTier, i64) {
    let tier = if monthly_orders >= 600 {
        RecipeCommissionTier::Highest
    } else if monthly_orders >= 101 {
        RecipeCommissionTier::Average
    } else {
        RecipeCommissionTier::Low
    };
    (tier, tier.bps())
}

/// Computes dynamic restaurant commission & net payout from `(line_total_minor, monthly_recipe_orders)` pairs.
pub fn calculate_dynamic_order_commission(items_with_monthly_volume: &[(i64, i64)]) -> (i64, i64) {
    let mut gross_minor: i64 = 0;
    let mut commission_minor: i64 = 0;
    for &(line_total_minor, monthly_orders) in items_with_monthly_volume {
        gross_minor += line_total_minor;
        let (_, bps) = recipe_commission_tier(monthly_orders);
        commission_minor += (line_total_minor * bps + 5000) / 10000;
    }
    let net_payout_minor = (gross_minor - commission_minor).max(0);
    (commission_minor, net_payout_minor)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_order_totals_with_percentage_coupon() {
        let items = vec![PricedLineItem {
            menu_item_id: "item_1".into(),
            name: "Margherita".into(),
            variant_id: None,
            variant_name: None,
            addons: vec![],
            quantity: 2,
            unit_price_minor: 1500,
            line_total_minor: 3000,
            instructions: None,
        }];
        let coupon = CouponSpec {
            code: "WELCOME20".into(),
            discount_type: "PERCENTAGE".into(),
            discount_value: 2000, // 20%
            min_order_minor: 1500,
            max_discount_minor: Some(800),
        };
        let totals = calculate_order_totals(&items, 150, 299, 99, 825, Some(&coupon));
        assert_eq!(totals.subtotal_minor, 3000);
        assert_eq!(totals.discount_minor, 600);
        // taxable_base = 2400 + 150 = 2550; tax = (2550 * 825 + 5000) / 10000 = 210
        assert_eq!(totals.tax_minor, 210);
        // total = 3000 + 150 + 299 + 99 + 210 - 600 = 3158
        assert_eq!(totals.total_minor, 3158);
    }

    #[test]
    fn test_restaurant_settlement_math() {
        let (commission, net) = calculate_restaurant_settlement(10000, 1500);
        assert_eq!(commission, 1500);
        assert_eq!(net, 8500);
    }

    #[test]
    fn test_recipe_commission_tiers() {
        assert_eq!(recipe_commission_tier(1), (RecipeCommissionTier::Low, 800));
        assert_eq!(recipe_commission_tier(100), (RecipeCommissionTier::Low, 800));
        assert_eq!(recipe_commission_tier(250), (RecipeCommissionTier::Average, 1000));
        assert_eq!(recipe_commission_tier(500), (RecipeCommissionTier::Average, 1000));
        assert_eq!(recipe_commission_tier(600), (RecipeCommissionTier::Highest, 1200));
        assert_eq!(recipe_commission_tier(1000), (RecipeCommissionTier::Highest, 1200));
    }

    #[test]
    fn test_dynamic_order_commission_mixed_recipes() {
        // 10000 @ 8% (800) + 10000 @ 10% (1000) + 10000 @ 12% (1200) = 3000 commission, 27000 net
        let (comm, net) = calculate_dynamic_order_commission(&[(10000, 45), (10000, 220), (10000, 750)]);
        assert_eq!(comm, 3000);
        assert_eq!(net, 27000);
    }
}
