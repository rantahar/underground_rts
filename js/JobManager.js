// js/JobManager.js
/**
 * Manages all jobs (tasks) available in the game world, such as digging or collecting food.
 * Ants request jobs from this manager.
 * @class
 */
// Pathfinder is needed to check if a job is reachable
class JobManager {
    /**
     * Creates an instance of JobManager.
     * @param {World} world - The game world instance.
     */
    constructor(world) {
        this.world = world;
        /**
         * Array of active jobs.
         * @type {Array<Object>}
         * @property {number} c - Column coordinate of the job.
         * @property {number} r - Row coordinate of the job.
         * @property {string} type - The type of job (e.g., 'DIG', 'FOOD').
         * @property {number|null} assignedTo - The ID of the ant assigned to this job, or null if unassigned.
         */
        this.jobs = []; // { c, r, type: 'DIG'|'FOOD', assignedTo: null }
        this.attackJobs = []; // { target: Structure|Ant, c, r, type: 'ATTACK', assignedTo: null }
    }

    /**
     * Adds a new job to the manager.
     * @param {number} c - The column coordinate for the job.
     * @param {number} r - The row coordinate for the job.
     * @param {string} [type=Config.JOB_TYPE_DIG] - The type of job to add.
     * @returns {boolean} True if the job was added, false otherwise.
     */
    addJob(c, r, type = Config.JOB_TYPE_DIG) {
        // Only add a job if the tile is appropriate for the job type and not already a job
        let isValidTile = false;
        if (type === Config.JOB_TYPE_DIG && this.world.grid[r] && this.world.grid[r][c] === Config.TILE_TYPE_DIRT) {
            isValidTile = true;
        } else if (type === Config.JOB_TYPE_FOOD && this.world.grid[r] && this.world.grid[r][c] === Config.TILE_TYPE_FOOD) {
            isValidTile = true;
        }

        if (isValidTile) {
            if (!this.jobs.some(job => job.c === c && job.r === r && job.type === type)) {
                this.jobs.push({ c, r, type: type, assignedTo: null });
                return true;
            }
        }
        return false;
    }

    /**
     * Removes a job from the manager.
     * @param {number} c - The column coordinate of the job to remove.
     * @param {number} r - The row coordinate of the job to remove.
     * @param {string} type - The type of job to remove.
     * @returns {boolean} True if the job was removed, false otherwise.
     */
    removeJob(c, r, type) {
        // Remove standard job (DIG/FOOD)
        const index = this.jobs.findIndex(job => job.c === c && job.r === r && job.type === type);
        if (index !== -1) {
            this.jobs.splice(index, 1);
            return true;
        }
        return false;
    }

    /**
     * Adds an attack job targeting a specific entity (Structure or Ant).
     * @param {Structure|Ant} targetEntity - The entity to attack.
     * @returns {boolean} True if the job was added, false otherwise.
     */
    addAttackJob(targetEntity) {
        if (!targetEntity || targetEntity.dead) return false;

        // Check if an attack job already exists for this target
        if (this.attackJobs.some(job => job.target === targetEntity)) {
            return false;
        }

        this.attackJobs.push({
            target: targetEntity, 
            c: targetEntity.c, 
            r: targetEntity.r, 
            type: Config.JOB_TYPE_ATTACK, 
            assignedTo: null
        });
        return true;
    }
    
    /**
     * Removes an attack job targeting a specific entity.
     * @param {Structure|Ant} targetEntity - The entity whose attack job should be removed.
     * @returns {boolean} True if the job was removed.
     */
    removeAttackJob(targetEntity) {
        const index = this.attackJobs.findIndex(job => job.target === targetEntity);
        if (index !== -1) {
            this.attackJobs.splice(index, 1);
            return true;
        }
        return false;
    }


    /**
     * Retrieves an unassigned job for a given ant, prioritizing attack/food/dig.
     * @param {Ant} ant - The ant requesting a job.
     * @returns {Object|null} The assigned job object, or null if no suitable job is found.
     */
    getJob(ant) {
        let bestJob = null;
        let bestAdjacentTile = null;
        let minDistance = Infinity;

        // Helper function to evaluate a job's reachability and distance
        const evaluateJob = (job, type) => {
            // Attack jobs are multi-assignable, so skip the assignedTo check for them.
            if ((job.type === Config.JOB_TYPE_ATTACK || job.assignedTo === null) && !job.target?.dead) {
                // Determine target coordinates based on job type
                const targetC = job.target ? job.target.c : job.c;
                const targetR = job.target ? job.target.r : job.r;

                // For attack jobs, ants path directly to the target tile or adjacent
                let adjacentWalkables;
                if (type === Config.JOB_TYPE_ATTACK) {
                    // Check if ant is already adjacent to target (within 1 tile heuristic distance)
                    const heuristicDist = Pathfinder.heuristic(ant.col, ant.row, targetC, targetR);
                    if (heuristicDist === 0) return false; // Ant is ON the target tile
                    
                    if (heuristicDist <= 1) {
                         // If we are already adjacent, path to the target tile itself for attack
                        adjacentWalkables = [{ col: targetC, row: targetR }];
                    } else {
                        // If far away, path to the best adjacent walkable tile
                        adjacentWalkables = this.findAllAdjacentWalkable(targetC, targetR);
                    }
                } else {
                    // Dig/Food jobs path to an adjacent walkable tile
                    adjacentWalkables = this.findAllAdjacentWalkable(targetC, targetR);
                }

                for (const adjTile of adjacentWalkables) {
                    const path = Pathfinder.findPath(ant.col, ant.row, adjTile.col, adjTile.row, this.world.grid);
                    if (path.length > 0) {
                        const distance = Pathfinder.heuristic(ant.col, ant.row, adjTile.col, adjTile.row);
                        if (distance < minDistance) {
                            minDistance = distance;
                            bestJob = job;
                            bestAdjacentTile = adjTile;
                            return true;
                        }
                    }
                }
            }
            return false;
        };

        // --- SOLDIER JOB PRIORITIES (ATTACK > PATROL > ...) ---
        if (ant.role === 'SOLDIER') {
            // 1. Prioritize Attack Jobs (search attackJobs array)
            for (const job of this.attackJobs) {
                if (evaluateJob(job, Config.JOB_TYPE_ATTACK)) {
                    // Attack jobs are multi-assignable. Do NOT assign to the ant ID.
                    return { job: bestJob, adjacentTile: bestAdjacentTile };
                }
            }
            // If no attack job found, Soldier returns null and enters Patrol logic in Ant.js update()
            return null;
        }

        // --- WORKER JOB PRIORITIES (FOOD > DIG) ---
        
        // 1. Prioritize food jobs (search jobs array)
        for (const job of this.jobs) {
            if (job.type === Config.JOB_TYPE_FOOD) {
                evaluateJob(job, Config.JOB_TYPE_FOOD);
            }
        }

        // 2. If no food jobs, look for dig jobs (search jobs array)
        if (!bestJob) {
            for (const job of this.jobs) {
                if (job.type === Config.JOB_TYPE_DIG) {
                    evaluateJob(job, Config.JOB_TYPE_DIG);
                }
            }
        }

        if (bestJob) {
            bestJob.assignedTo = ant.id; // Assign the job
            return { job: bestJob, adjacentTile: bestAdjacentTile };
        }
        return null; // No suitable job found
    }

    /**
     * Finds an adjacent walkable (sky) tile to a given target tile.
     * This is used to path ants to a tile next to a job or structure.
     * @param {number} targetCol - The column of the target tile.
     * @param {number} targetRow - The row of the target tile.
     * @returns {Array<Object>} An array of objects with col and row of walkable tiles.
     */
    findAllAdjacentWalkable(targetCol, targetRow) {
        const walkableTiles = [];
        const directions = [
            { dc: 0, dr: -1 }, // Up
            { dc: 0, dr: 1 },  // Down
            { dc: -1, dr: 0 }, // Left
            { dc: 1, dr: 0 }   // Right
        ];

        for (const dir of directions) {
            const newCol = targetCol + dir.dc;
            const newRow = targetRow + dir.dr;

            if (newCol >= 0 && newCol < Config.MAP_WIDTH &&
                newRow >= 0 && newRow < Config.MAP_HEIGHT &&
                this.world.grid[newRow][newCol] === Config.TILE_TYPE_SKY) {
                walkableTiles.push({ col: newCol, row: newRow });
            }
        }
        return walkableTiles;
    }

    /**
     * Finds a single adjacent walkable (sky) tile to a given target tile.
     * This is used to path ants to a tile next to a job or structure.
     * @param {number} targetCol - The column of the target tile.
     * @param {number} targetRow - The row of the target tile.
     * @returns {{col: number, row: number}|null} An object with col and row of the walkable tile, or null if none found.
     */
    findAdjacentWalkable(targetCol, targetRow) {
        const walkableTiles = this.findAllAdjacentWalkable(targetCol, targetRow);
        if (walkableTiles.length > 0) {
            return walkableTiles[0]; // Return the first found walkable tile
        }
        return null;
    }

    /**
     * Checks if there is an active job at the specified coordinates.
     * @param {number} c - The column coordinate.
     * @param {number} r - The row coordinate.
     * @param {string|null} [type=null] - Optional job type to filter by.
     * @returns {boolean} True if an active job exists at the location (and type if specified), false otherwise.
     */
    isJobActive(c, r, type = null) {
        // Check standard jobs
        if (type) {
            if (this.jobs.some(job => job.c === c && job.r === r && job.type === type)) return true;
        } else {
            if (this.jobs.some(job => job.c === c && job.r === r)) return true;
        }

        // Check attack jobs (Attack job locations are marked by the target entity's position)
        if (type === Config.JOB_TYPE_ATTACK || !type) {
             return this.attackJobs.some(job => job.c === c && job.r === r && job.assignedTo === null && !job.target.dead);
        }

        return false;
    }

    /**
     * Unassigns a job, making it available for other ants.
     * @param {Object} job - The job object to unassign.
     */
    unassignJob(job) {
        if (job) {
            job.assignedTo = null;
        }
    }
}