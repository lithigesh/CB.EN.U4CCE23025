const express = require('express');
const app = express();
const port = 3000;
require('dotenv').config();

const accessToken = process.env.ACCESS_TOKEN;

const routes = require('./routes/route');
app.use('/',routes);

app.get('/', (req, res) => {
    res.send('Welcome to the Vehicle Scheduling API');
});

app.listen(port, () => {
    console.log(`Server is running on http://localhost:${port}`);
})