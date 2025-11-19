const express = require('express');
const router = express.Router();
const pool = require('../db');
router.get('/', async (req, res) => {
    try {
        const { from, to, category } = req.query;
        if (!from || !to) {
            return res.status(400).json({ error: 'from and to are required (YYYY-MMDD)' });
        }
        const params = [from, to];
        let categoryFilter = '';
        if (category) {
            categoryFilter = 'AND dp.category_name = ?';
            params.push(category);
        }
        // Heatmap + table: basic SKU performance within date range
        const [rows] = await pool.query(
            `SELECT
 si.product_id,
 dp.product_name,
 dp.category_name,
 SUM(si.line_total) AS sales_value,
 SUM(si.quantity) AS sales_volume,
 AVG(si.selling_price) AS avg_selling_price
 FROM v_sales_items si
 LEFT JOIN dim_products dp ON dp.product_id = si.product_id
 WHERE si.order_date BETWEEN ? AND ?
${categoryFilter}
 GROUP BY si.product_id, dp.product_name, dp.category_name
 ORDER BY sales_value DESC`,
            params
        );
        const heatmap = rows.map(r => ({
            product_id: r.product_id,
            product_name: r.product_name,
            category_name: r.category_name,
            sales_volume: Number(r.sales_volume),
            margin_pct: 0, // TODO: compute when COGS per SKU is available
        }));
        const table = rows.map(r => ({
            sku: r.product_id,
            name: r.product_name,
            category: r.category_name,
            selling_price: Number(r.avg_selling_price), cost_price: 0, // TODO: from v_foodcost/recipes
            margin_pct: 0, // TODO
            velocity: Number(r.sales_volume),
            wastage_pct: 0, // TODO: join v_wastage
        }));
        const insights = [
            'High margin + low velocity -> promote high potential items.',
            'Low margin + high velocity -> re-cost or combo pricing.',
        ];
        res.json({
            filters: { from, to, category: category || null },
            heatmap,
            table,
            insights,
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});
module.exports = router;
