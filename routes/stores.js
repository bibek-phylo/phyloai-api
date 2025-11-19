const express = require('express');
const router = express.Router();
const pool = require('../db');
router.get('/', async (req, res) => {
    try {
        const { from, to } = req.query;
        if (!from || !to) {
            return res.status(400).json({ error: 'from and to are required (YYYY-MM-DD)' });
        }
        // Aggregate metrics per store
        const [storeRows] = await pool.query(
            `SELECT
 s.store_id,
 ds.store_name,
 ds.city,
 ds.latitude AS lat,
 ds.longitude AS lng,
 SUM(s.net_sales) AS sales,
 COUNT(DISTINCT s.txnid) AS orders,
 SUM(s.net_sales) / NULLIF(COUNT(DISTINCT s.txnid), 0) AS avg_ticket
 FROM v_sales_orders s
 LEFT JOIN dim_stores ds ON ds.store_id = s.store_id
 WHERE s.order_date BETWEEN ? AND ?
 GROUP BY s.store_id, ds.store_name, ds.city, ds.latitude, ds.longitude`,
            [from, to]
        );
        const stores = storeRows.map(r => ({
            store_id: r.store_id,
            store_name: r.store_name || `Store ${r.store_id}`, city: r.city,
            lat: r.lat,
            lng: r.lng,
            metrics: {
                sales: Number(r.sales),
                profit_pct: 0, // TODO: join with v_foodcost for margin
                avg_ticket: Number(r.avg_ticket),
                growth_pct: 0, // TODO: compare vs previous period
                staff_efficiency: 0, // TODO: add logic later
            },
        }));
        // Simple trend: daily sales per store
        const [trendRows] = await pool.query(
            `SELECT order_date AS date, store_id, SUM(net_sales) AS sales
 FROM v_sales_orders
 WHERE order_date BETWEEN ? AND ?
 GROUP BY order_date, store_id
 ORDER BY order_date`,
            [from, to]
        );
        res.json({
            stores,
            trend: trendRows.map(r => ({
                date: r.date,
                store_id: r.store_id,
                sales: Number(r.sales),
            })),
            summary_insights: [
                'Delhi outlets under-index in desserts vs system average.',
            ],
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});
module.exports = router;