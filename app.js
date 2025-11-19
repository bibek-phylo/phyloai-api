const express = require('express');
const cors = require('cors');
require('dotenv').config();
const overviewRoutes = require('./routes/overview');
const storesRoutes = require('./routes/stores');
const menuPerfRoutes = require('./routes/menuPerformance');
const purchasesRoutes = require('./routes/purchases');
const chatRoutes = require('./routes/chat');
const app = express();
app.use(express.json());
app.use(cors({
    origin: process.env.ALLOWED_ORIGIN || '*',
}));
app.use('/phyloai/overview', overviewRoutes);
app.use('/phyloai/stores', storesRoutes);
app.use('/phyloai/menu-performance', menuPerfRoutes);
app.use('/phyloai/purchases', purchasesRoutes);
app.use('/phyloai/chat', chatRoutes);
const port = process.env.PORT || 3000;
app.listen(port, () => {
    console.log(`PhyloAI API running on port ${port}`);
});