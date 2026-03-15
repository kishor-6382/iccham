const express = require('express');
const path = require('path');
const cors = require('cors');

const app = express();
app.use(cors());

// Serve static files from the current directory
app.use(express.static(__dirname));

// Send back the index.html for any other requests (SPA behavior)
app.get(/(.*)/, (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`=================================`);
    console.log(`🚀 Iccham Static Server Running!`);
    console.log(`👉 http://localhost:${PORT}`);
    console.log(`=================================`);
});
