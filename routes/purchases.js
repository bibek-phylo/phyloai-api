const express = require('express');
const router = express.Router();
const pool = require('../db');
router.get('/', async (req, res) => {
    try {
        const { from, to } = req.query;
        if (!from || !to) {
            return res.status(400).json({ error: 'from and to are required (YYYY-MMDD)' });
        }
        // Food cost trend (rough, using v_sales_orders + v_foodcost placeholder)
        const [salesRows] = await pool.query(
            `SELECT order_date AS date, SUM(net_sales) AS sales
 FROM v_sales_orders
 WHERE order_date BETWEEN ? AND ?
 GROUP BY order_date
 ORDER BY order_date`,
            [from, to]
        );
        const foodCostTrend = salesRows.map(r => ({
            date: r.date,
            sales: Number(r.sales),
            food_cost: Number(r.sales) * 0.32,
            food_cost_pct: 32.0,
        }));
        // Supplier-level example (price volatility)
        const [vendorRows] = await pool.query(
            `SELECT
 vp.vendor_id,
 dv.vendor_name,
 vp.sku_name,
 AVG(vp.unit_price) AS avg_price
 FROM v_purchases vp
 LEFT JOIN dim_vendors dv ON dv.vendor_id = vp.vendor_id
 WHERE vp.received_at BETWEEN ? AND ?
 GROUP BY vp.vendor_id, dv.vendor_name, vp.sku_name
 LIMIT 50`,
            [from, to]
        );
        const vendors = Object.values(vendorRows.reduce((acc, r) => {
            if (!acc[r.vendor_id]) {
                acc[r.vendor_id] = {
                    vendor_id: r.vendor_id,
                    vendor_name: r.vendor_name,
                    avg_price_volatility: 0, // TODO: compute using STDDEV
                    items: [],
                };
            }
            acc[r.vendor_id].items.push({
                sku_name: r.sku_name,
                avg_price: Number(r.avg_price),
                price_change_pct: 0, // TODO: compare vs previous period
            });
            return acc;
        }, {}));
        const alerts = [
            'Tomato cost up 13% vs last month -> revise menu pricing. (placeholder)',
        ];
        res.json({
            range: { from, to },
            food_cost_trend: foodCostTrend,
            suppliers: vendors,
            alerts,
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});
module.exports = router;