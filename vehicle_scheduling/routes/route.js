const router = require('express').Router();
const axios = require('axios'); 

const controller = require('../controllers/vechicele_details');

router.get('/vehicles', controller.getVehicles);
router.get('/depots', controller.getDepots);
router.get('/maintenance-schedule', controller.getMaintenanceSchedule);

module.exports = router;

