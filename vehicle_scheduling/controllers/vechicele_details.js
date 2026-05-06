const axios = require("axios");
const path = require('path');
const { Log } = require(path.join(__dirname, '..', 'logging_middleware', 'log'));

const accessToken = process.env.ACCESS_TOKEN ;
const depotsUrl = 'http://20.207.122.201/evaluation-service/depots';
const vehiclesUrl = 'http://20.207.122.201/evaluation-service/vehicles';

const toNumber = (value, fallback = 0) => {
    const num = Number(value);
    return Number.isFinite(num) ? num : fallback;
};

const normalizeVehicle = (vehicle, index) => {
    const id = vehicle.id || vehicle.vehicleId || vehicle.vehicle_id || vehicle.TaskID || `Vehicle-${index + 1}`;
    const name = vehicle.name || vehicle.vehicleName || vehicle.vehicle_name || `Vehicle ${index + 1}`;
    const depotId = vehicle.depotId || vehicle.depot_id || vehicle.depot || vehicle.DepotID || vehicle.DepotId || null;
    const rawDuration = vehicle.duration ?? vehicle.maintenanceDuration ?? vehicle.maintenance_duration ?? vehicle.hours ?? vehicle.Duration;
    const rawScore = vehicle.score ?? vehicle.operationalImpactScore ?? vehicle.operational_impact_score ?? vehicle.operationalImpact ?? vehicle.Impact;

    return {
        ...vehicle,
        id,
        name,
        depotId: depotId === null || depotId === undefined ? null : String(depotId),
        duration: Math.max(1, Math.ceil(toNumber(rawDuration, 0))),
        score: Math.max(0, toNumber(rawScore, 0)),
        operationalImpact: vehicle.operationalImpact || `Impact: ${toNumber(rawScore, 0)}`
    };
};

const normalizeDepot = (depot, index) => {
    const id = depot.id || depot.depotId || depot.depot_id || depot.ID || `Depot-${index + 1}`;
    const mechanicHours = toNumber(depot.mechanicHours ?? depot.MechanicHours, 0);
    return { ...depot, id: String(id), mechanicHours };
};

const extractArray = (payload) => {
    if (Array.isArray(payload)) return payload;
    if (!payload || typeof payload !== 'object') return [];

    const commonKeys = ['data', 'vehicles', 'depots', 'items', 'results', 'list'];
    for (const key of commonKeys) {
        if (Array.isArray(payload[key])) return payload[key];
        if (payload[key] && typeof payload[key] === 'object') {
            for (const nestedKey of commonKeys) {
                if (Array.isArray(payload[key][nestedKey])) return payload[key][nestedKey];
            }
        }
    }

    return [];
};

const getVehicles = async (req, res) => {
    await Log('backend', 'info', 'controller', 'Fetching vehicles from evaluation API');
    try {
        const response = await axios.get(vehiclesUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
        await Log('backend', 'debug', 'controller', `Fetched ${Array.isArray(response.data) ? response.data.length : 0} vehicles`);
        res.json(response.data);
    } catch (error) {
        await Log('backend', 'error', 'controller', `Error fetching vehicles: ${error.message}`);
        res.status(500).json({ error: 'Failed to fetch vehicles' });
    }
};

const getDepots = async (req, res) => {
    await Log('backend', 'info', 'controller', 'Fetching depots from evaluation API');
    try {
        const response = await axios.get(depotsUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
        await Log('backend', 'debug', 'controller', `Fetched ${Array.isArray(response.data) ? response.data.length : 0} depots`);
        res.json(response.data);
    } catch (error) {
        await Log('backend', 'error', 'controller', `Error fetching depots: ${error.message}`);
        res.status(500).json({ error: 'Failed to fetch depots' });
    }
};

const solveKnapsack = async (vehicles, budget) => {
    const n = vehicles.length;
    await Log('backend', 'debug', 'service', `solveKnapsack called with ${n} vehicles and budget ${budget}`);
    if (n === 0 || budget === 0) {
        return {
            selectedVehicles: [],
            totalScore: 0,
            totalHours: 0,
            remainingBudget: budget
        };
    }

    
    const dp = Array(n + 1).fill(null).map(() => Array(budget + 1).fill(0));

    for (let i = 1; i <= n; i++) {
        for (let w = 0; w <= budget; w++) {
            const vehicle = vehicles[i - 1];
            const vehicleDuration = vehicle.duration;
            const vehicleScore = vehicle.score;

            if (vehicleDuration <= w) {
                
                dp[i][w] = Math.max(
                    vehicleScore + dp[i - 1][w - vehicleDuration],
                    dp[i - 1][w]
                );
            } else {
                dp[i][w] = dp[i - 1][w];
            }
        }
    }

    const selectedVehicles = [];
    let remainingBudget = budget;

    for (let i = n; i > 0; i--) {
        if (dp[i][remainingBudget] !== dp[i - 1][remainingBudget]) {
            const vehicle = vehicles[i - 1];
            const vehicleDuration = vehicle.duration;
            selectedVehicles.push({
                vehicleId: vehicle.id || `Vehicle-${i}`,
                vehicleName: vehicle.name || `Vehicle ${i}`,
                duration: vehicleDuration,
                score: vehicle.score,
                operationalImpact: vehicle.operationalImpact || `Impact: ${vehicle.score}`
            });
            remainingBudget -= vehicleDuration;
        }
    }

    const totalHours = budget - remainingBudget;
    Log('backend', 'info', 'service', `solveKnapsack selected ${selectedVehicles.length} vehicles, totalScore=${dp[n][budget]}, totalHours=${totalHours}`);
    return {
        selectedVehicles: selectedVehicles.reverse(),
        totalScore: dp[n][budget],
        totalHours: totalHours,
        remainingBudget: remainingBudget,
        maxBudget: budget
    };
};


const getMaintenanceSchedule = async (req, res) => {
    const parsedBudget = parseInt(req.query.budget, 10);
    const dailyBudget = Number.isInteger(parsedBudget) && parsedBudget > 0 ? parsedBudget : 8;
    await Log('backend', 'info', 'controller', `Generating maintenance schedule with budget=${dailyBudget}`);
    try {
        const [vehiclesResponse, depotsResponse] = await Promise.all([
            axios.get(vehiclesUrl, { headers: { Authorization: `Bearer ${accessToken}` } }),
            axios.get(depotsUrl, { headers: { Authorization: `Bearer ${accessToken}` } })
        ]);

        const vehicles = extractArray(vehiclesResponse.data);
        const depots = extractArray(depotsResponse.data);
        await Log('backend', 'debug', 'controller', `Vehicles payload type=${typeof vehiclesResponse.data}, extracted=${vehicles.length}`);
        await Log('backend', 'debug', 'controller', `Depots payload type=${typeof depotsResponse.data}, extracted=${depots.length}`);
        const normalizedVehicles = Array.isArray(vehicles)
            ? vehicles.map((vehicle, index) => normalizeVehicle(vehicle, index)).filter(vehicle => vehicle.duration > 0)
            : [];
        const normalizedDepots = Array.isArray(depots)
            ? depots.map((depot, index) => normalizeDepot(depot, index))
            : [];

        if (!Array.isArray(normalizedVehicles) || normalizedVehicles.length === 0) {
            await Log('backend', 'warn', 'controller', 'No vehicles returned from API or empty list');
            return res.json({
                status: 'success',
                schedulingCriteria: { dailyMechanicHourBudget: dailyBudget, algorithm: '0/1 Knapsack Problem' },
                schedule: {},
                summary: { totalDepots: Array.isArray(depots) ? depots.length : 0, totalVehiclesAvailable: 0, totalVehiclesSelected: 0, totalCombinedScore: 0 },
                timestamp: new Date().toISOString()
            });
        }

        const vehiclesByDepot = {};
        normalizedVehicles.forEach(vehicle => {
            const depotId = vehicle.depotId;
            if (!depotId) return;
            if (!vehiclesByDepot[depotId]) vehiclesByDepot[depotId] = [];
            vehiclesByDepot[depotId].push(vehicle);
        });

        const schedule = {};
        let totalScore = 0;
        let totalVehiclesSelected = 0;
        const hasDepotMapping = Object.keys(vehiclesByDepot).length > 0;

        if (hasDepotMapping) {
            for (const depotId of Object.keys(vehiclesByDepot)) {
                const depotVehicles = vehiclesByDepot[depotId];
                const result = await solveKnapsack(depotVehicles, dailyBudget);
                schedule[depotId] = result;
                totalScore += result.totalScore;
                totalVehiclesSelected += result.selectedVehicles.length;
            }
        } else if (normalizedDepots.length > 0) {
            await Log('backend', 'warn', 'controller', 'Vehicle payload has no depot mapping; allocating tasks across depots from common pool');
            let remainingVehicles = [...normalizedVehicles];

            for (const depot of normalizedDepots) {
                const perDepotBudget = depot.mechanicHours > 0 ? Math.min(dailyBudget, Math.floor(depot.mechanicHours)) : dailyBudget;
                const result = await solveKnapsack(remainingVehicles, perDepotBudget);
                schedule[depot.id] = result;
                totalScore += result.totalScore;
                totalVehiclesSelected += result.selectedVehicles.length;
                const selectedIds = new Set(result.selectedVehicles.map((vehicle) => String(vehicle.vehicleId)));
                remainingVehicles = remainingVehicles.filter((vehicle) => !selectedIds.has(String(vehicle.id)));
            }
        } else {
            const result = await solveKnapsack(normalizedVehicles, dailyBudget);
            schedule.global = result;
            totalScore += result.totalScore;
            totalVehiclesSelected += result.selectedVehicles.length;
        }

        normalizedDepots.forEach((depot) => {
            if (!schedule[depot.id]) {
                schedule[depot.id] = {
                    selectedVehicles: [],
                    totalScore: 0,
                    totalHours: 0,
                    remainingBudget: dailyBudget,
                    maxBudget: dailyBudget
                };
            }
        });

        await Log('backend', 'info', 'controller', `Generated schedule for ${Object.keys(schedule).length} depots, selected ${totalVehiclesSelected} vehicles`);

        res.json({
            status: 'success',
            schedulingCriteria: { dailyMechanicHourBudget: dailyBudget, algorithm: '0/1 Knapsack Problem'},
            schedule,
            summary: { totalDepots: Object.keys(schedule).length, totalVehiclesAvailable: normalizedVehicles.length, totalVehiclesSelected, totalCombinedScore: totalScore },
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        await Log('backend', 'error', 'controller', `Error in maintenance scheduling: ${error.message}`);
        res.status(500).json({ error: 'Failed to generate maintenance schedule', message: error.message });
    }
};




module.exports = {
    getVehicles,
    getDepots,
    getMaintenanceSchedule,
    solveKnapsack
};

