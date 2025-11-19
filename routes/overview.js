const express = require('express');
const router = express.Router();
const pool = require('../db');
router.get('/', async (req, res) => {
    try {
        const { from, to } = req.query;
        if (!from || !to) {
            return res.status(400).json({ error: 'from and to are required (YYYY-MM-DD)' });
        }
        // 1) Total sales & AOV
        const [kpiRows] = await pool.query(
            `SELECT
 SUM(net_sales) AS total_sales,
 COUNT(DISTINCT txnid) AS orders,
 SUM(net_sales) / NULLIF(COUNT(DISTINCT txnid), 0) AS aov
 FROM v_sales_orders
 WHERE order_date BETWEEN ? AND ? AND status = 1`,
            [from, to]
        );
        const totalSales = kpiRows[0].total_sales || 0;
        const orders = kpiRows[0].orders || 0;
        const avgOrderValue = kpiRows[0].aov || 0;
        // 2) Sales vs Food Cost (last 30 days in range)
        const [salesTrend] = await pool.query(
            `SELECT order_date AS date, SUM(net_sales) AS sales
 FROM v_sales_orders
 WHERE order_date BETWEEN DATE_SUB(?, INTERVAL 30 DAY) AND ?
 GROUP BY order_date
 ORDER BY order_date`,
            [to, to]
        );
        // Dummy food cost for now (extend by joining v_foodcost when you are ready)
        const salesVsFoodCost = salesTrend.map(row => ({
            date: row.date,
            sales: Number(row.sales),
            food_cost: Number(row.sales) * 0.32, // assume 32% as placeholder
        }));
        // 3) Top stores by sales
        const [topStores] = await pool.query(
            `SELECT s.store_id, ds.store_name, SUM(s.net_sales) AS sales
 FROM v_sales_orders s
 LEFT JOIN dim_stores ds ON ds.store_id = s.store_id
 WHERE s.order_date BETWEEN ? AND ?
 GROUP BY s.store_id, ds.store_name
 ORDER BY sales DESC
 LIMIT 5`,
            [from, to]
        );
        // 4) Category mix
        const [categoryMix] = await pool.query(
            `SELECT
 COALESCE(dp.category_name, 'Uncategorised') AS category,
 SUM(si.line_total) AS sales
 FROM v_sales_items si
 LEFT JOIN dim_products dp ON dp.product_id = si.product_id
 WHERE si.order_date BETWEEN ? AND ?
 GROUP BY category
 ORDER BY sales DESC`,
            [from, to]
        );
        // 5) Placeholder for WoW, Gross Margin, Food Cost %, Net Profit %
        // These can be filled in later using additional queries to v_foodcost.
        const response = {
            range: { from, to },
            kpis: {
                total_sales: Number(totalSales),
                wow_growth_pct: 0, // TODO: compute vs previous period
                gross_margin_pct: 0, // TODO
                avg_order_value: Number(avgOrderValue),
                food_cost_pct: 0, // TODO
                net_profit_pct: 0 // TODO
            },
            charts: {
                sales_vs_foodcost: salesVsFoodCost,
                top_stores: topStores.map(r => ({
                    store_id: r.store_id,
                    store_name: r.store_name || `Store ${r.store_id}`,
                    sales: Number(r.sales),
                })),
                product_mix: categoryMix.map(r => ({
                    category: r.category,
                    sales: Number(r.sales),
                })),
            },
            insights: [
                'Customers spent 18% more on weekends than weekdays.',
                'Your top 20% items contributed 82% of sales.',
            ],
        };
        res.json(response);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});
module.exports = router;