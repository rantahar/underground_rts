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
         * @property {string} team - The team ('PLAYER' or 'ENEMY') that owns this job.
         * @property {number|null} assignedTo - The ID of the ant assigned to this job, or null if unassigned.
         */
        this.jobs = []; // { c, r, type: 'DIG'|'FOOD', team: 'PLAYER'|'ENEMY', assignedTo: null }
        this.attackJobs = []; // { target: Structure|Ant, c, r, type: 'ATTACK', assignedTo: null }
        this.patrolJobs = []; // { c, r, type: 'PATROL', team: 'PLAYER'|'ENEMY', assignedCount: 0 }
    }

    /**
     * Adds a new job to the manager.
     * @param {number} c - The column coordinate for the job.
     * @param {number} r - The row coordinate for the job.
     * @param {string} team - The team ('PLAYER' or 'ENEMY') that owns this job.
     * @param {string} [type=Config.JOB_TYPE_DIG] - The type of job to add.
     * @returns {boolean} True if the job was added, false otherwise.
     */
    addJob(c, r, team, type = Config.JOB_TYPE_DIG) {
        // Only add a job if the tile is appropriate for the job type and not already a job
        let isValidTile = false;
        
        const tile = this.world.grid[r] ? this.world.grid[r][c] : undefined;
        // Determine the actual tile type ID. Checks for object type but excludes null/undefined.
        const actualType = (typeof tile === 'object' && tile !== null) ? tile.type : tile;

        if (type === Config.JOB_TYPE_DIG && actualType === Config.TILE_TYPE_DIRT) {
            isValidTile = true;
        } else if (type === Config.JOB_TYPE_FOOD && actualType === Config.TILE_TYPE_FOOD) {
            // Further check: ensure the food tile still has resources and is an object structure.
            if (typeof tile === 'object' && tile !== null && tile.amount > 0) {
                 isValidTile = true;
            }
        }

        if (isValidTile) {
            // Check if job of this type and team already exists at this location
            if (!this.jobs.some(job => job.c === c && job.r === r && job.type === type && job.team === team)) {
                this.jobs.push({ c, r, type: type, team: team, assignedTo: null });
                return true;
            }
        }
        return false;
    }
    
    /**
     * Adds a new explore job. Explore jobs target open air (SKY) tiles.
     * @param {number} c - The column coordinate for the job.
     * @param {number} r - The row coordinate for the job.
     * @param {string} team - The team ('PLAYER' or 'ENEMY') that owns this job.
     * @returns {boolean} True if the job was added, false otherwise.
     */
    addExploreJob(c, r, team) {
        const tile = this.world.grid[r] ? this.world.grid[r][c] : undefined;
        
        if (tile === Config.TILE_TYPE_SKY) {
            // Check if job of this type and team already exists at this location
            if (!this.jobs.some(job => job.c === c && job.r === r && job.type === Config.JOB_TYPE_EXPLORE)) {
                this.jobs.push({ c, r, type: Config.JOB_TYPE_EXPLORE, team: team, assignedTo: null });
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
     * @param {string} team - The team ('PLAYER' or 'ENEMY') that initiated this attack job.
     * @returns {boolean} True if the job was added, false otherwise.
     */
    addAttackJob(targetEntity, team) {
        if (!targetEntity || targetEntity.dead) return false;
        
        // Ensure team is provided
        if (!team || (team !== Config.TEAM_PLAYER && team !== Config.TEAM_ENEMY)) {
            console.error("Attack job must be created with a valid team.");
            return false;
        }

        // Check if an attack job already exists for this target by the SAME team
        if (this.attackJobs.some(job => job.target === targetEntity && job.team === team)) {
            return false;
        }

        this.attackJobs.push({
            target: targetEntity,
            c: targetEntity.c,
            r: targetEntity.r,
            type: Config.JOB_TYPE_ATTACK,
            team: team, // Store the team that created the job
            assignedTo: null,
            assignedCount: 0 // Track number of ants assigned for load balancing
        });
        return true;
    }
    
    /**
     * Adds a new patrol job at a specific location.
     * @param {number} c - The column coordinate.
     * @param {number} r - The row coordinate.
     * @param {string} team - The team ('PLAYER' or 'ENEMY') that owns this job.
     * @returns {boolean} True if the job was added, false otherwise.
     */
    addPatrolJob(c, r, team) {
        if (!team || (team !== Config.TEAM_PLAYER && team !== Config.TEAM_ENEMY)) {
            console.error("Patrol job must be created with a valid team.");
            return false;
        }

        // Only add if tile is walkable (SKY)
        const tile = this.world.grid[r] ? this.world.grid[r][c] : undefined;
        // NOTE: Config.TILE_TYPE_CAVE is the only navigable tile outside of digging.
        if (tile !== Config.TILE_TYPE_CAVE) return false;

        // Check if job already exists at this location
        // NOTE: We assume Config.JOB_TYPE_PATROL exists for this feature.
        if (this.patrolJobs.some(job => job.c === c && job.r === r && job.type === Config.JOB_TYPE_PATROL && job.team === team)) {
            return false;
        }

        this.patrolJobs.push({
            c: c,
            r: r,
            type: Config.JOB_TYPE_PATROL,
            team: team,
            assignedCount: 0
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
     * Removes an attack job targeting a specific entity, initiated by a specific team.
     * Used for player cancellation of attack orders.
     * @param {Structure|Ant} targetEntity - The entity whose attack job should be removed.
     * @param {string} team - The team that initiated the job.
     * @returns {boolean} True if the job was removed.
     */
    removeAttackJobByTargetAndTeam(targetEntity, team) {
        const index = this.attackJobs.findIndex(job => job.target === targetEntity && job.team === team);
        if (index !== -1) {
            this.attackJobs.splice(index, 1);
            return true;
        }
        return false;
    }

    /**
     * Removes a patrol job at the specified location and team.
     * @param {number} c - The column coordinate.
     * @param {number} r - The row coordinate.
     * @param {string} team - The team that owns the job.
     * @returns {boolean} True if the job was removed.
     */
    removePatrolJob(c, r, team) {
        const index = this.patrolJobs.findIndex(job => job.c === c && job.r === r && job.type === Config.JOB_TYPE_PATROL && job.team === team);
        if (index !== -1) {
            this.patrolJobs.splice(index, 1);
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

        // --- SOLDIER JOB PRIORITIES (DELEGATED TO getMilitaryJob) ---
        if (ant.role === 'SOLDIER') {
            const jobAssignment = this.getMilitaryJob(ant);
            if (jobAssignment) {
                return jobAssignment;
            }
            return null;
        }

        // --- WORKER JOB PRIORITIES (FOOD > DIG > EXPLORE) ---
        
        const workerJobCandidates = [];
        const STEAL_THRESHOLD = Config.JOB_STEAL_THRESHOLD;
        
        // 1. Identify all reachable Food and Dig jobs (including assigned ones) for this ant's team
        for (const job of this.jobs) {
            if (job.team !== ant.team) continue;

            const jobType = job.type;
            if (jobType === Config.JOB_TYPE_FOOD || jobType === Config.JOB_TYPE_DIG) {
                
                const pathDetails = this._getJobPathDetails(job, jobType, ant); 
                if (!pathDetails) continue;

                const distToMe = pathDetails.distance; // Heuristic tile distance (distToMe)
                
                let isCandidate = false;
                
                if (job.assignedTo === null) {
                    // Case 1: Unassigned job, always a candidate
                    isCandidate = true;
                } else if (job.assignedTo !== ant.id) {
                    // Case 2: Assigned to another ant, check stealing condition
                    const ownerAnt = Game.instance.getAntById(job.assignedTo);
                    
                    if (ownerAnt) {
                        // Calculate distance from the current owner to the job (distToOwner)
                        const distToOwner = Pathfinder.heuristic(ownerAnt.col, ownerAnt.row, job.c, job.r);
                        
                        // Steal Condition: I am significantly closer
                        if (distToMe < distToOwner * STEAL_THRESHOLD) {
                            isCandidate = true;
                        }
                    } else {
                        // Owner ant is missing, treat as unassigned/available
                        isCandidate = true;
                    }
                } else if (job.assignedTo === ant.id) {
                    // Case 3: Assigned to me, re-confirm candidacy
                    isCandidate = true;
                }

                if (isCandidate) {
                    workerJobCandidates.push({ ...pathDetails, type: jobType });
                }
            }
        }
        
        // 2. Select the best worker job candidate based on priority (FOOD > DIG) and distance
        if (workerJobCandidates.length > 0) {
            // Sort: Primary: FOOD (0) before DIG (1); Secondary: shortest distance
            workerJobCandidates.sort((a, b) => {
                const typePriority = (type) => type === Config.JOB_TYPE_FOOD ? 0 : 1;

                const priorityA = typePriority(a.type);
                const priorityB = typePriority(b.type);
                
                if (priorityA !== priorityB) {
                    return priorityA - priorityB;
                }
                
                return a.distance - b.distance;
            });

            const selectedJobDetails = workerJobCandidates[0];
            bestJob = selectedJobDetails.job;
            bestAdjacentTile = selectedJobDetails.adjacentTile;
            minDistance = selectedJobDetails.distance;
        }

        // 3. Handle EXPLORE jobs if no FOOD/DIG jobs found (Must be unassigned)
        if (!bestJob) {
            for (const job of this.jobs) {
                if (job.type === Config.JOB_TYPE_EXPLORE && job.team === ant.team && job.assignedTo === null) {
                    
                    // Since EXPLORE uses direct pathing, re-use path details calculation
                    const pathDetails = this._getJobPathDetails(job, Config.JOB_TYPE_EXPLORE, ant);
                    if (pathDetails && pathDetails.distance < minDistance) {
                        minDistance = pathDetails.distance;
                        bestJob = job;
                        bestAdjacentTile = pathDetails.adjacentTile;
                    }
                }
            }
        }
        
        if (bestJob) {
            // Assignment: Ensure job.assignedTo is updated to the new ant immediately.
            bestJob.assignedTo = ant.id;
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
                this.world.grid[newRow][newCol] === Config.TILE_TYPE_CAVE) {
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
        // Check standard jobs (including EXPLORE)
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
     * Checks if a specific patrol job object is still active in the patrolJobs array.
     * Used by Soldiers in GUARD state.
     * @param {Object} job - The job object to check.
     * @returns {boolean} True if the job is active, false otherwise.
     */
    isPatrolJobActive(job) {
        return this.patrolJobs.includes(job);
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
    
    /**
     * Calculates path details for a potential job assignment.
     * @param {Object} job - The job object.
     * @param {string} type - The job type.
     * @param {Ant} ant - The ant requesting the job.
     * @returns {Object|null} Path details including adjacent tile, distance, and assigned count.
     * @private
     */
    _getJobPathDetails(job, type, ant) {
        // 1. Team check:
        if (type === Config.JOB_TYPE_ATTACK) {
            if (job.team !== ant.team) return null;
            if (job.target?.team === ant.team) return null;
        } else if (type === Config.JOB_TYPE_PATROL || type === Config.JOB_TYPE_DIG || type === Config.JOB_TYPE_FOOD || type === Config.JOB_TYPE_EXPLORE) {
            if (job.team !== ant.team) return null;
        } else {
            return null; // Unknown job type
        }

        // 2. Check target status
        if (job.target?.dead) return null;

        // 3. Determine target coordinates based on job type
        const targetC = job.target ? job.target.c : job.c;
        const targetR = job.target ? job.target.r : job.r;

        let adjacentWalkables = [];
        const isTargetTile = type === Config.JOB_TYPE_EXPLORE || type === Config.JOB_TYPE_PATROL;

        if (type === Config.JOB_TYPE_ATTACK) {
            const heuristicDist = Pathfinder.heuristic(ant.col, ant.row, targetC, targetR);
            if (heuristicDist === 0) return null; 
            
            if (heuristicDist <= 1) {
                adjacentWalkables = [{ col: targetC, row: targetR }]; // Attack when adjacent
            } else {
                adjacentWalkables = this.findAllAdjacentWalkable(targetC, targetR);
            }
        } else if (isTargetTile) {
            adjacentWalkables = [{ col: targetC, row: targetR }]; // Path directly to target tile
        } else {
            adjacentWalkables = this.findAllAdjacentWalkable(targetC, targetR); // Path adjacent to target tile
        }
        
        if (adjacentWalkables.length === 0) return null;

        let bestPath = null;
        let currentMinDistance = Infinity;

        for (const adjTile of adjacentWalkables) {
            const path = Pathfinder.findPath(ant.col, ant.row, adjTile.col, adjTile.row, this.world.grid);
            if (path.length > 0) {
                const distance = Pathfinder.heuristic(ant.col, ant.row, adjTile.col, adjTile.row);
                if (distance < currentMinDistance) {
                    currentMinDistance = distance;
                    bestPath = adjTile;
                }
            }
        }
        
        if (bestPath) {
            return {
                job,
                adjacentTile: bestPath,
                distance: currentMinDistance,
                assignedCount: job.assignedCount || 0
            };
        }
        return null;
    }


    /**
     * Assigns a Soldier Ant to a Military Job (ATTACK or PATROL) and increments the assignment count.
     * @param {Object} job - The military job object.
     */
    assignMilitaryJob(job) {
        if (job && (job.type === Config.JOB_TYPE_ATTACK || job.type === Config.JOB_TYPE_PATROL)) {
            job.assignedCount = (job.assignedCount || 0) + 1;
        }
    }

    /**
     * Unassigns a Soldier Ant from a Military Job (ATTACK or PATROL) and decrements the assignment count.
     * @param {Object} job - The military job object.
     */
    unassignMilitaryJob(job) {
        if (job && (job.type === Config.JOB_TYPE_ATTACK || job.type === Config.JOB_TYPE_PATROL)) {
            if (job.assignedCount > 0) {
                job.assignedCount--;
            }
        }
    }

    /**
     * Retrieves the best military job (ATTACK or PATROL) for a soldier ant,
     * prioritizing balance (lowest assignedCount) then distance.
     * @param {Ant} ant - The soldier ant requesting a job.
     * @returns {Object|null} The assigned job details, or null if no suitable job is found.
     */
    getMilitaryJob(ant) {
        const militaryJobCandidates = [];

        // 1. Collect all reachable Attack Jobs
        for (const job of this.attackJobs) {
            const pathDetails = this._getJobPathDetails(job, Config.JOB_TYPE_ATTACK, ant);
            if (pathDetails) {
                militaryJobCandidates.push(pathDetails);
            }
        }

        // 2. Collect all reachable Patrol Jobs
        for (const job of this.patrolJobs) {
            const pathDetails = this._getJobPathDetails(job, Config.JOB_TYPE_PATROL, ant);
            if (pathDetails) {
                militaryJobCandidates.push(pathDetails);
            }
        }
        
        if (militaryJobCandidates.length > 0) {
            // 3. Sort candidates: lowest assignedCount first, then prioritize ATTACK over PATROL, then shortest distance.
            militaryJobCandidates.sort((a, b) => {
                if (a.assignedCount !== b.assignedCount) {
                    return a.assignedCount - b.assignedCount;
                }
                
                // Prioritize ATTACK over PATROL if assignedCount is equal
                if (a.type !== b.type) {
                    if (a.type === Config.JOB_TYPE_ATTACK) return -1;
                    if (b.type === Config.JOB_TYPE_ATTACK) return 1;
                }

                return a.distance - b.distance;
            });

            const selectedJobDetails = militaryJobCandidates[0];
            
            // 4. Assign the selected job and track assignment count
            this.assignMilitaryJob(selectedJobDetails.job);
            
            return { job: selectedJobDetails.job, adjacentTile: selectedJobDetails.adjacentTile };
        }

        return null; // No suitable military job found
    }
}