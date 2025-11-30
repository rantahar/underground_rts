// js/Ant.js
//
 
/**
 * Represents an autonomous agent in the ant colony, responsible for various tasks
 * like digging and hauling food.
 * @class
 */
class Ant {
    /**
     * Creates an instance of Ant.
     * @param {World} world - The game world instance.
     * @param {JobManager} jobManager - The job manager instance.
     * @param {number} id - Unique identifier for the ant.
     * @param {number} startCol - Starting column position.
     * @param {number} startRow - Starting row position.
     * @param {string} type - The type of unit (e.g., "WORKER", "SOLDIER").
     * @param {Queen} queen - The Queen instance that spawned this ant.
     */
    constructor(world, jobManager, id, startCol, startRow, type, queen) {
        this.world = world;
        this.jobManager = jobManager;
        this.id = id;
        this.col = startCol;
        this.row = startRow;
        this.x = (startCol * Config.TILE_SIZE) + (Config.TILE_SIZE / 2);
        this.y = (startRow * Config.TILE_SIZE) + (Config.TILE_SIZE / 2);
        
        this.queen = queen;
        this.team = queen.team; // Inherit team from the Queen

        this.type = type;
        const typeData = UNIT_TYPES[type];
        if (!typeData) {
            console.error(`Unknown unit type: ${type}`);
            // Fallback to WORKER if type is invalid
            this.type = 'WORKER';
            // eslint-disable-next-line no-func-assign
            typeData = UNIT_TYPES['WORKER'];
        }
        this.typeData = typeData; // Store typeData for easy access

        this.speed = typeData.speed;
        this.role = typeData.role;

        // Health and Status
        this.health = typeData.health;
        this.dead = false;
        this.attackTimer = 0; // Timer for attack cooldown (Soldiers)

        // Set color based on role and team
        if (this.team === Config.TEAM_ENEMY) {
            this.color = this.role === 'SOLDIER' ? Config.COLORS.ENEMY_SOLDIER : Config.COLORS.ENEMY_WORKER;
        } else {
            this.color = typeData.color; // Use default color for player ants
        }

        this.vx = 0; // Velocity X for orientation
        this.vy = 0; // Velocity Y for orientation
        
        // Possible states: 'IDLE', 'MOVING', 'WORKING', 'HAUL', 'PATROL', 'WAIT', 'GUARD'
        this.state = 'IDLE'; // Initialize state property for _setState
        this._setState('IDLE');
        this.path = []; // Current path to follow
        this.currentPathTarget = null; // The next tile in the path currently moving towards
        this.currentJob = null; // The job this ant is assigned to
        this.workTimer = typeData.workTime; // Timer for 'WORKING' state, now data-driven
        this.carryingFood = false; // True if the ant is carrying food
        this.targetStructure = null; // The target structure (e.g., Queen) for 'HAUL' state
        this.jobCheckCooldown = 0; // Timer for checking new jobs in IDLE state
        this.guardAnchor = null; // Used for PATROL/GUARD state (c, r)
    }

    /**
     * Applies damage to the ant. If health drops to zero or below, the ant dies.
     * @param {number} damage - The amount of damage taken.
     */
    takeDamage(damage) {
        if (this.dead) return;

        this.health -= damage;

        if (this.health <= 0) {
            this.dead = true;
            console.log(`Ant ${this.id} (${this.type}) died.`);

            if (this.currentJob) {
                // Unassign military jobs using unassignMilitaryJob (ATTACK/PATROL)
                if (this.currentJob.type === Config.JOB_TYPE_ATTACK || this.currentJob.type === Config.JOB_TYPE_PATROL) {
                    this.jobManager.unassignMilitaryJob(this.currentJob);
                } else {
                    // Unassign worker jobs
                    this.jobManager.unassignJob(this.currentJob);
                }
                this.currentJob = null;
            }
        }
    }
    
    /**
     * Initiates movement of the ant to a target tile.
     * @param {number} targetCol - The target column.
     * @param {number} targetRow - The target row.
     * @returns {boolean} - True if a path was found and movement initiated, false otherwise.
     */
    moveTo(targetCol, targetRow) {
        const newPath = Pathfinder.findPath(this.col, this.row, targetCol, targetRow, this.world.grid);
        if (newPath.length > 0) {
            this.path = newPath;
            this.path.shift(); // Remove current position from path
            this.currentPathTarget = this.path.shift(); // Set the first actual step as target
            this._setState('MOVING');
            return true;
        } else {
            this.currentPathTarget = null;
            // If there was a current job, unassign it as the path is blocked
            if (this.currentJob) {
                // Check if it's a military job that needs assignedCount decrement
                if (this.currentJob.type === Config.JOB_TYPE_ATTACK || this.currentJob.type === Config.JOB_TYPE_PATROL) {
                    this.jobManager.unassignMilitaryJob(this.currentJob);
                } else {
                    this.jobManager.unassignJob(this.currentJob);
                }
                this.currentJob = null;
            }
            this._setState('IDLE');
            return false; // Path not found (removed console log)
        }
    }

    /**
     * Updates the ant's state and behavior based on its current state.
     */
    update() {
        if (this.dead) return; // Dead ants do nothing

        if (this.role === 'SOLDIER') {
            this.attackTimer--;
            // Only search for targets if we are not WORKING or HAULing
            // Only search for targets if we are not moving, working, or hauling.
            // When moving, the movement loop handles interruption if combat is necessary.
            if (this.attackTimer <= 0 && this.state !== 'MOVING' && this.state !== 'WORKING' && this.state !== 'HAUL') {
                this._handleSoldierCombat();
            }
        }
        
        switch (this.state) {
            case 'IDLE':
                if (this.jobCheckCooldown <= 0) {
                    // --- ENEMY AI LOGIC ---
                    if (this.team === Config.TEAM_ENEMY) {
                        if (this.role === 'SOLDIER') {
                            // 1. Soldiers prioritize Attack Jobs
                            const jobAssignment = this.jobManager.getJob(this);
                            if (jobAssignment) {
                                this.currentJob = jobAssignment.job;
                                this.targetStructure = jobAssignment.job.target;
                                if (this.moveTo(jobAssignment.adjacentTile.col, jobAssignment.adjacentTile.row)) {
                                    this.state = 'MOVING';
                                } else {
                                    // Enemy soldiers still use unassignAttackJob if job fails to prevent count creep.
                                    this.jobManager.unassignMilitaryJob(this.currentJob); 
                                    this.currentJob = null;
                                }
                            }
                            
                            // 2. If no Attack Job, begin Patrol (Radius 15)
                            if (!this.currentJob) {
                                const patrolTarget = this._findPatrolTarget(Config.DEFAULT_PATROL_RADIUS, this.queen.c, this.queen.r); // Patrol near own Queen (Radius 6)
                                if (patrolTarget) {
                                    if (this.moveTo(patrolTarget.col, patrolTarget.row)) {
                                        this._setState('PATROL');
                                    } else {
                                        this._startWait(Config.MIN_IDLE_WAIT_FRAMES, Config.MAX_IDLE_WAIT_FRAMES);
                                    }
                                } else {
                                    this._startWait(Config.MIN_IDLE_WAIT_FRAMES, Config.MAX_IDLE_WAIT_FRAMES);
                                }
                            }
                        } else if (this.role === 'WORKER') {
                            // Enemy workers prioritize: Digging specific random location > Food jobs > Hauling
                            if (this.carryingFood) {
                                this._handleHaul(); // Haul to closest drop-off
                            } else {
                                // 1. Check for global FOOD/DIG/EXPLORE jobs
                                const jobAssignment = this.jobManager.getJob(this);
                                if (jobAssignment) {
                                    this._handleJobAssignment(jobAssignment);
                                } else {
                                    // 2. If no managed jobs, pick a random Dig tile near the Queen (radius 1-15)
                                    const digTarget = this._findRandomDigTarget(Config.ENEMY_DIG_MAX_RADIUS, this.queen.c, this.queen.r);
                                    if (digTarget) {
                                        // Create and assign a temporary dig job (no need for JobManager assignment tracking here)
                                        this.currentJob = { c: digTarget.col, r: digTarget.row, type: Config.JOB_TYPE_DIG, assignedTo: this.id };
                                        
                                        const adjacentWalkable = this.jobManager.findAdjacentWalkable(digTarget.col, digTarget.row);
                                        if (adjacentWalkable && this.moveTo(adjacentWalkable.col, adjacentWalkable.row)) {
                                            this._setState('MOVING'); // Will transition to WORKING
                                        } else {
                                            this.currentJob = null;
                                            this._startWait(Config.MIN_IDLE_WAIT_FRAMES, Config.MAX_IDLE_WAIT_FRAMES);
                                        }
                                    } else {
                                        this._startWait(Config.MIN_IDLE_WAIT_FRAMES, Config.MAX_IDLE_WAIT_FRAMES); // Wait if no dig target found
                                    }
                                }
                            }
                        }
                    }
                    // --- PLAYER LOGIC ---
                    else if (this.team === Config.TEAM_PLAYER) {
                        if (this.role === 'SOLDIER') {
                            // 1. Soldiers acquire military jobs (ATTACK or PATROL) using load balancing
                            const jobAssignment = this.jobManager.getMilitaryJob(this);

                            if (jobAssignment) {
                                this.currentJob = jobAssignment.job;
                                if (this.currentJob.type === Config.JOB_TYPE_ATTACK) {
                                    this.targetStructure = jobAssignment.job.target;
                                } else {
                                    // PATROL jobs do not have a target structure
                                    this.targetStructure = null; 
                                }

                                if (this.moveTo(jobAssignment.adjacentTile.col, jobAssignment.adjacentTile.row)) {
                                    this.state = 'MOVING'; 
                                } else {
                                    // Failed to move, unassign the military job
                                    this.jobManager.unassignMilitaryJob(this.currentJob);
                                    this.currentJob = null;
                                }
                            }
                            
                            // 2. If no Military Job, begin default Patrol (near Queen)
                            if (!this.currentJob) {
                                const patrolTarget = this._findPatrolTarget(Config.DEFAULT_PATROL_RADIUS, this.queen.c, this.queen.r); // Patrol near player Queen (Radius 6)
                                if (patrolTarget) {
                                    if (this.moveTo(patrolTarget.col, patrolTarget.row)) {
                                        this._setState('PATROL'); // Enter PATROL state for default patrolling
                                    } else {
                                        this._startWait(Config.MIN_IDLE_WAIT_FRAMES, Config.MAX_IDLE_WAIT_FRAMES); // Failed pathfinding, wait and try again
                                    }
                                } else {
                                    this._startWait(Config.MIN_IDLE_WAIT_FRAMES, Config.MAX_IDLE_WAIT_FRAMES); // No valid target found, wait and try again
                                }
                            }
                        } else if (this.role === 'WORKER') {
                            if (this.carryingFood) {
                                this._handleHaul(this.queen); // Haul to player queen
                            } else {
                                // Look for jobs (FOOD/DIG/EXPLORE)
                                const jobAssignment = this.jobManager.getJob(this);
                                if (jobAssignment) {
                                    this._handleJobAssignment(jobAssignment);
                                }
                            }
                        }
                    }
                    this.jobCheckCooldown = Config.ANT_JOB_CHECK_COOLDOWN;
                } else {
                    this.jobCheckCooldown--;
                }
                break;

            case 'GUARD':
                // Soldier is guarding a fixed patrol spot. Check if enemies are nearby.
                // Guard anchor is set when arriving at a PATROL job destination.
                if (this.jobCheckCooldown <= 0) {
                    if (this._findImmediateEnemyTarget()) {
                        // Combat is handled by _handleSoldierCombat hook outside the switch
                        this.jobCheckCooldown = Config.ANT_JOB_CHECK_COOLDOWN;
                        return; 
                    }

                    // Check if the current Patrol Job is still active in the manager
                    if (this.currentJob && 
                        this.currentJob.type === Config.JOB_TYPE_PATROL && 
                        this.jobManager.isPatrolJobActive(this.currentJob)) {
                        
                        // If ant reached the last move target, find a new spot to patrol within the anchor radius.
                        if (!this.currentPathTarget && this.path.length === 0) {
                             if (!this._moveWithinGuardRadius()) {
                                  // If no move target found nearby, wait a short period.
                                  this._startWait(Config.MIN_IDLE_WAIT_FRAMES, Config.MAX_IDLE_WAIT_FRAMES);
                              }
                        }
                        
                    } else {
                         // Job removed by player, release ant and unassign count
                         this.jobManager.unassignMilitaryJob(this.currentJob);
                         this._setState('IDLE');
                         this.currentJob = null;
                         this.guardAnchor = null;
                    }
                    this.jobCheckCooldown = Config.ANT_JOB_CHECK_COOLDOWN;
                } else {
                    this.jobCheckCooldown--;
                }
                break;

            case 'PATROL': // Currently used for default roaming patrol
            case 'MOVING':
                // Validation: Check if the worker job was stolen mid-journey.
                // We exclude military jobs as they are managed via assignedCount check upon arrival/re-check.
                if (this.currentJob &&
                    this.currentJob.type !== Config.JOB_TYPE_ATTACK &&
                    this.currentJob.type !== Config.JOB_TYPE_PATROL &&
                    this.currentJob.assignedTo !== this.id) {
                    
                    this._setState('IDLE');
                    this.currentJob = null;
                    return;
                }

                // If currentPathTarget is null (e.g., reached previous segment, or path just started)
                if (!this.currentPathTarget) {
                    // Try to get the next segment from the path
                    if (this.path.length > 0) {
                        this.currentPathTarget = this.path.shift();
                    } else {
                        // Path completed. Determine next state based on goal.
                        if (this.currentJob && this.currentJob.type === Config.JOB_TYPE_EXPLORE) {
                            // Ant reached the Explore tile (which is Air/Walkable)
                            const dx = Math.abs(this.x - (this.currentJob.c * Config.TILE_SIZE + Config.TILE_SIZE / 2));
                            const dy = Math.abs(this.y - (this.currentJob.r * Config.TILE_SIZE + Config.TILE_SIZE / 2));
                            if (dx < Config.TILE_SIZE / 2 && dy < Config.TILE_SIZE / 2) {
                                // Close enough, begin scouting period
                                this.workTimer = Config.EXPLORE_SCOUT_DURATION; // Use configured duration
                                this._setState('EXPLORE');
                            } else {
                                // Pathfinding error, unassign and idle
                                this.jobManager.unassignJob(this.currentJob);
                                this.currentJob = null;
                                this._setState('IDLE');
                            }
                        } else if (this.currentJob && this.currentJob.type === Config.JOB_TYPE_PATROL) {
                            // Soldier reached a player-set Patrol Job destination
                            this.guardAnchor = { c: this.currentJob.c, r: this.currentJob.r };
                            this.currentJob = this.currentJob; // Keep job assigned while guarding
                            this._setState('GUARD');
                        } else if (this.currentJob && this.currentJob.type !== Config.JOB_TYPE_ATTACK) {
                            // Worker finished moving towards a non-attack job (e.g., DIG or FOOD)
                            const dx = Math.abs(this.col - this.currentJob.c);
                            const dy = Math.abs(this.row - this.currentJob.r);
                            if ((dx === 1 && dy === 0) || (dx === 0 && dy === 1)) {
                                this._setState('WORKING');
                                this.workTimer = this.typeData.workTime; // Use type-specific work time
                            } else {
                                this.jobManager.unassignJob(this.currentJob);
                                this.currentJob = null;
                                this._setState('IDLE');
                            }
                        } else if (this.currentJob && this.currentJob.type === Config.JOB_TYPE_ATTACK) {
                            // Soldier reached attack position
                            this.targetStructure = this.currentJob.target;
                            this._setState('ATTACK'); // Transition to ATTACK state to enforce proximity
                        } else if (this.targetStructure) {
                            const dx = Math.abs(this.col - this.targetStructure.c);
                            const dy = Math.abs(this.row - this.targetStructure.r);
                            if ((dx === 1 && dy === 0) || (dx === 0 && dy === 1) || (dx === 0 && dy === 0)) {
                                if (this.carryingFood) {
                                    this.targetStructure.depositFood(1);
                                    this.carryingFood = false;
                                    this.targetStructure = null;
                                    this._setState('IDLE');
                                }
                            } else {
                                this.targetStructure = null;
                                this._setState('IDLE');
                            }
                        } else {
                            // Finished moving towards a structure (HAUL) or general MOVING
                            this._setState('IDLE');
                        }
                        return;
                    }
                }
                
                // If in PATROL state (default roaming) and path finished, transition to WAIT
                if (this.state === 'PATROL' && !this.currentPathTarget && this.path.length === 0) {
                    this._startWait(Config.MIN_PATROL_WAIT_FRAMES, Config.MAX_PATROL_WAIT_FRAMES); // Wait longer after reaching patrol destination
                    return;
                }
                // If MOVING state finished and no specific target, go IDLE
                if (this.state === 'MOVING' && !this.currentPathTarget && this.path.length === 0) {
                    this._setState('IDLE');
                    return;
                }

                // If currentPathTarget is STILL null after attempting to retrieve a new segment, something is fundamentally wrong.
                if (!this.currentPathTarget) {
                    console.error("Ant in MOVING state with null currentPathTarget and empty path. This should not happen. Transitioning to IDLE.");
                    this.jobManager.unassignMilitaryJob(this.currentJob); // Ensure military job is released if path fails
                    this._setState('IDLE');
                    return;
                }

                const targetX = (this.currentPathTarget.col * Config.TILE_SIZE) + (Config.TILE_SIZE / 2);
                const targetY = (this.currentPathTarget.row * Config.TILE_SIZE) + (Config.TILE_SIZE / 2);

                const dx = targetX - this.x;
                const dy = targetY - this.y;
                const distance = Math.sqrt(dx * dx + dy * dy);

                if (distance > this.speed) {
                    this.vx = (dx / distance) * this.speed; // Store velocity for orientation
                    this.vy = (dy / distance) * this.speed; // Store velocity for orientation
                    this.x += this.vx;
                    this.y += this.vy;
                } else {
                    this.x = targetX;
                    this.y = targetY;
                    this.col = this.currentPathTarget.col;
                    this.row = this.currentPathTarget.row;
                    this.currentPathTarget = null; // Reached current path segment target
                    this.vx = 0; // Stop movement, reset velocity
                    this.vy = 0; // Stop movement, reset velocity
                }
                break;

            case 'WAIT':
                this.workTimer--; // Reusing workTimer for waiting
                if (this.workTimer <= 0) {
                    // Check if we were waiting after reaching a persistent Patrol Point
                    if (this.state === 'WAIT' && this.currentJob && this.currentJob.type === Config.JOB_TYPE_PATROL) {
                        this._setState('GUARD');
                    } else if (this.state === 'WAIT' && this.currentJob && this.currentJob.type === Config.JOB_TYPE_ATTACK) {
                        // Attack jobs should never wait, they go straight to ATTACK state on arrival, or IDLE if they drop the job.
                        this._setState('IDLE');
                    } else {
                        // Default Patrol wait finished
                        this._setState('IDLE');
                    }
                }
                break;

            case 'ATTACK':
                // Soldier assigned to an attack job only focuses on pathing/staying close to the target.
                // Actual combat is handled by the global _handleSoldierCombat hook.

                if (this.targetStructure && !this.targetStructure.dead) {
                    const dx = Math.abs(this.col - this.targetStructure.c);
                    const dy = Math.abs(this.row - this.targetStructure.r);
                    // Check if ant is in attack range (Manhattan distance <= 1)
                    const inAttackRange = (Math.abs(this.col - this.targetStructure.c) + Math.abs(this.row - this.targetStructure.r)) <= 1;

                    if (!inAttackRange) {
                        // If target moved away, re-path to an adjacent position.
                        const adjacentWalkable = this.jobManager.findAdjacentWalkable(this.targetStructure.c, this.targetStructure.r);
                        if (adjacentWalkable && this.moveTo(adjacentWalkable.col, adjacentWalkable.row)) {
                            // Successfully initiated move, state is now MOVING. Keep currentJob and targetStructure reference.
                        } else {
                            // Cannot reach target, drop the job and go IDLE
                            this.jobManager.unassignMilitaryJob(this.currentJob);
                            this.targetStructure = null;
                            this.currentJob = null;
                            this._setState('IDLE');
                        }
                    }
                    // If adjacent, stay in ATTACK state until target dies.
                } else {
                    // Target is dead or gone
                    if (this.currentJob) {
                        // If job exists, unassign it first to decrement count
                        this.jobManager.unassignMilitaryJob(this.currentJob);
                        // We rely on Game/Structure logic to remove the target, but remove our job reference.
                        if (this.targetStructure) {
                            this.jobManager.removeAttackJob(this.targetStructure);
                        }
                    }
                    this.targetStructure = null;
                    this.currentJob = null;
                    this._setState('IDLE');
                }
                break;
 
            case 'EXPLORE':
                this.workTimer--; // Reusing workTimer for scouting duration (30 frames)
                if (this.workTimer <= 0) {
                    if (this.currentJob) {
                        // Action: Remove job and return to IDLE
                        this.jobManager.removeJob(this.currentJob.c, this.currentJob.r, this.currentJob.type);
                        this.currentJob = null;
                    }
                    this._setState('IDLE');
                }
                break;

            case 'WORKING':
                this.workTimer--;
                if (this.workTimer <= 0) {
                    if (this.currentJob) {
                        const digResult = this.world.dig(this.currentJob.c, this.currentJob.r);
                        
                        if (digResult === 'FOOD' || digResult === 'DIRT') {
                            if (this._isTileVisible(this.currentJob.c, this.currentJob.r)) {
                                Game.instance.soundManager.playDig();
                            }
                        }
                        
                        if (digResult === 'FOOD') {
                            this.carryingFood = true;
                            // Target structure will be set in _handleHaul (nearest drop-off)
                            this._setState('HAUL');
                            // Do NOT remove the food job here. It should persist until the food resource is depleted.
                        } else if (digResult === 'DIRT') {
                            this._setState('IDLE');
                            this.jobManager.removeJob(this.currentJob.c, this.currentJob.r, this.currentJob.type); // Remove dig job
                        } else {
                            // Dig failed (e.g., tile was already dug by another ant or became bedrock)
                            // Unassign, but don't remove the job in case it's still valid for another ant.
                            this.jobManager.unassignJob(this.currentJob);
                            this._setState('IDLE');
                        }
                        // If it was a FOOD job, we keep this.currentJob assigned so the ant can return to it.
                        // If it was a DIRT job (L404) or failed job (L408), we must clear it.
                        if (this.currentJob.type !== Config.JOB_TYPE_FOOD) {
                           this.currentJob = null;
                        }
                    } else {
                        this._setState('IDLE');
                    }
                }
                break;

            case 'HAUL':
                if (!this.targetStructure || this.targetStructure.dead || this.targetStructure.type !== 'QUEEN') {
                    // If ant just entered HAUL state (targetStructure is null) and is carrying food,
                    // we must find the drop-off target and initiate movement.
                    if (this.carryingFood && !this.targetStructure) {
                        const dropOffTarget = this._findClosestDropOff();
                        
                        if (dropOffTarget) {
                            this.targetStructure = dropOffTarget;
                            // Attempt to move to the adjacent tile of the new target structure
                            const adjacentWalkable = this.jobManager.findAdjacentWalkable(this.targetStructure.c, this.targetStructure.r);
                            if (adjacentWalkable && this.moveTo(adjacentWalkable.col, adjacentWalkable.row)) {
                                // moveTo successfully set state to MOVING. Exit HAUL for this frame.
                                return;
                            }
                        }
                    }
                    
                    // If setup failed (no target or path), or if target was dead/wrong type, drop food and go idle.
                    this._setState('IDLE');
                    this.carryingFood = false;
                    this.targetStructure = null;
                    return;
                }

                // Calculate distance to the target Queen in pixels
                const queenPixelX = (this.targetStructure.c * Config.TILE_SIZE) + (Config.TILE_SIZE / 2);
                const queenPixelY = (this.targetStructure.r * Config.TILE_SIZE) + (Config.TILE_SIZE / 2);

                const distToQueen = Math.sqrt(
                    Math.pow(this.x - queenPixelX, 2) +
                    Math.pow(this.y - queenPixelY, 2)
                );

                if (distToQueen < Config.TILE_SIZE * 0.75) { // If close enough (within ~0.75 tile size)
                    this.targetStructure.depositFood(1);
                    this.carryingFood = false;
                    this.targetStructure = null;
                    if (this.currentJob && this.currentJob.type === Config.JOB_TYPE_FOOD) {
                        // Worker has dropped off food, return to work site.
                        const adjacentWalkable = this.jobManager.findAdjacentWalkable(this.currentJob.c, this.currentJob.r);
                        if (adjacentWalkable && this.moveTo(adjacentWalkable.col, adjacentWalkable.row)) {
                            // State changed to MOVING. It will land in WORKING state eventually.
                        } else {
                            // Cannot path back, unassign job and go IDLE
                            this.jobManager.unassignJob(this.currentJob);
                            this.currentJob = null;
                            this._setState('IDLE');
                        }
                    } else {
                        this._setState('IDLE');
                    }
                } else {
                    // If not close enough, ensure it's still moving towards the queen
                    // This logic is mostly handled by MOVING state when target is set
                    // We need to make sure the ant has a path to the queen.
                    if (!this.currentPathTarget || (this.currentPathTarget.col !== this.targetStructure.c || this.currentPathTarget.row !== this.targetStructure.r)) {
                         const adjacentWalkable = this.jobManager.findAdjacentWalkable(this.targetStructure.c, this.targetStructure.r);
                         if (adjacentWalkable && this.moveTo(adjacentWalkable.col, adjacentWalkable.row)) {
                             // Successfully initiated move to queen
                         } else {
                             // Cannot path to queen, drop food and go idle for now
                             this.carryingFood = false;
                             this.targetStructure = null;
                             this._setState('IDLE');
                         }
                    }
                }
                break;
        }
    }

    /**
     * Soldier AI logic: check adjacent and current tile for enemy units/structures and attack.
     * Resets this.attackTimer if an attack is successful.
     * @private
     */
    _handleSoldierCombat() {
        const attackRange = Config.UNIT_ATTACK_RANGE; // Max Manhattan distance for attack range
        const attackDamage = this.typeData.attackDamage || 1;
        
        // 1. Identify all enemy targets within range (Manhattan distance <= 1)
        const targets = [];
        
        // Check 9 tiles (current + 8 neighbors)
        for (let dc = -attackRange; dc <= attackRange; dc++) {
            for (let dr = -attackRange; dr <= attackRange; dr++) {
                // Requirement is "on the same square and adjacent squares" which translates to Manhattan dist <= 1
                if (Math.abs(dc) + Math.abs(dr) <= Config.UNIT_ATTACK_RANGE) {
                    const targetC = this.col + dc;
                    const targetR = this.row + dr;

                    // Search for Structures
                    const structure = this.world.getStructureAt(targetC, targetR);
                    if (structure && structure.team !== this.team && !structure.dead) {
                        targets.push(structure);
                    }
                    
                    // Search for Ants (Units)
                    const ant = this.world.getAntAt(targetC, targetR);
                    if (ant && ant.team !== this.team && !ant.dead) {
                        targets.push(ant);
                    }
                }
            }
        }

        // 2. Attack the first valid target found
        if (targets.length > 0) {
            const target = targets[0]; // Simple first-target priority
            
            // Attack it
            target.takeDamage(attackDamage);
            
            // Only play hit sound if the soldier is visible to the player
            if (this._isTileVisible(this.col, this.row)) {
                Game.instance.soundManager.playHit();
            }
            
            // Reset attack timer
            this.attackTimer = this.typeData.attackSpeed || 30; // Use type data
        }
    }
 
    /**
     * Finds an enemy structure or ant immediately adjacent to the current position.
     * @returns {Structure|Ant|null} The closest enemy target or null.
     * @private
     */
    _findImmediateEnemyTarget() {
        const attackRange = Config.UNIT_ATTACK_RANGE;
        
        for (let dc = -attackRange; dc <= attackRange; dc++) {
            for (let dr = -attackRange; dr <= attackRange; dr++) {
                if (Math.abs(dc) + Math.abs(dr) <= Config.UNIT_ATTACK_RANGE) {
                    const targetC = this.col + dc;
                    const targetR = this.row + dr;

                    const structure = this.world.getStructureAt(targetC, targetR);
                    if (structure && structure.team !== this.team && !structure.dead) return structure;
                    
                    const ant = this.world.getAntAt(targetC, targetR);
                    if (ant && ant.team !== this.team && !ant.dead) return ant;
                }
            }
        }
        return null;
    }

    /**
     * Finds a random walkable tile within a small radius of the guard anchor and initiates movement.
     * @returns {boolean} True if movement was initiated, false otherwise.
     * @private
     */
    _moveWithinGuardRadius() {
        if (!this.guardAnchor) return false;

        const radius = Config.GUARD_PATROL_RADIUS; // (2R+1)x(2R+1) area
        const maxTries = Config.GUARD_PATROL_MAX_TRIES;
        const anchorCol = this.guardAnchor.c;
        const anchorRow = this.guardAnchor.r;

        for (let i = 0; i < maxTries; i++) {
            const offsetCol = Math.floor(Math.random() * (2 * radius + 1)) - radius;
            const offsetRow = Math.floor(Math.random() * (2 * radius + 1)) - radius;

            const targetCol = anchorCol + offsetCol;
            const targetRow = anchorRow + offsetRow;

            // Check boundaries and if tile is walkable (sky)
            if (targetCol >= 0 && targetCol < Config.MAP_WIDTH &&
                targetRow >= 0 && targetRow < Config.MAP_HEIGHT &&
                this.world.grid[targetRow][targetCol] === Config.TILE_TYPE_CAVE) {
                
                // Final validation: ensure a path exists from current position to the target
                const path = Pathfinder.findPath(this.col, this.row, targetCol, targetRow, this.world.grid);
                if (path.length > 0) {
                    return this.moveTo(targetCol, targetRow);
                }
            }
        }
        return false; // Failed to find a patrol move target
    }


 // --- Utility Methods ---

    /**
     * Finds the closest drop-off structure ('DROP_OFF' role) for the ant's team.
     * @returns {Structure|null} The closest drop-off structure or null.
     * @private
     */
    _findClosestDropOff() {
        if (!Game.instance) return null;

        let closest = null;
        let minDistanceSq = Infinity;

        // Filter structures by team and role
        const dropOffs = Game.instance.structures.filter(s => s.team === this.team && s.role === 'DROP_OFF' && !s.dead);

        for (const structure of dropOffs) {
            // Use squared distance for comparison
            const dx = structure.c - this.col;
            const dy = structure.r - this.row;
            const distSq = dx * dx + dy * dy;

            if (distSq < minDistanceSq) {
                minDistanceSq = distSq;
                closest = structure;
            }
        }
        return closest;
    }

    /**
     * Handles the transition from IDLE to MOVING for job assignment (Workers).
     * @param {Object} jobAssignment - The job and adjacent tile returned by jobManager.getJob().
     * @private
     */
    _handleJobAssignment(jobAssignment) {
        this.currentJob = jobAssignment.job;
        if (this.moveTo(jobAssignment.adjacentTile.col, jobAssignment.adjacentTile.row)) {
            this._setState('MOVING');
        } else {
            this.jobManager.unassignJob(this.currentJob);
            this.currentJob = null;
        }
    }

    /**
     * Handles the transition from IDLE (carrying food) to HAUL state (Workers).
     * Finds the closest DROP_OFF structure and targets it.
     * @private
     */
    _handleHaul() {
        this._setState('HAUL');
        
        // Find the closest drop-off point for this ant's team
        const dropOffTarget = this._findClosestDropOff();

        if (dropOffTarget) {
            this.targetStructure = dropOffTarget;

            // Move towards an adjacent walkable tile next to the target structure
            const adjacentWalkable = this.jobManager.findAdjacentWalkable(this.targetStructure.c, this.targetStructure.r);
            if (adjacentWalkable && this.moveTo(adjacentWalkable.col, adjacentWalkable.row)) {
                this._setState('MOVING');
            } else {
                // Cannot path to target, drop food and go idle
                this.carryingFood = false;
                this.targetStructure = null;
                this._setState('IDLE');
            }
        } else {
            // No drop-off found (e.g., Queen died and no Storage exists)
            this.carryingFood = false;
            this._setState('IDLE');
        }
    }


 /**
 * Finds a random valid sky tile for a soldier to patrol to within a given radius of a specified location.
 * @param {number} radius - The maximum tile distance from the anchor location.
 * @param {number} anchorCol - The column of the patrol anchor (usually the Queen).
 * @param {number} anchorRow - The row of the patrol anchor (usually the Queen).
 * @returns {{col: number, row: number}|null} A tile coordinate object or null if none found.
 * @private
 */
_findPatrolTarget(radius, anchorCol, anchorRow) {
    const maxTries = Config.PATROL_TARGET_MAX_TRIES;
    const queenCol = anchorCol;
    const queenRow = anchorRow;

    for (let i = 0; i < maxTries; i++) {
        // Generate random offset within radius
        const offsetCol = Math.floor(Math.random() * (2 * radius + 1)) - radius;
        const offsetRow = Math.floor(Math.random() * (2 * radius + 1)) - radius;

        const targetCol = queenCol + offsetCol;
        const targetRow = queenRow + offsetRow;

        // Check boundaries and if tile is walkable (sky)
        if (targetCol >= 0 && targetCol < Config.MAP_WIDTH &&
            targetRow >= 0 && targetRow < Config.MAP_HEIGHT &&
            this.world.grid[targetRow][targetCol] === Config.TILE_TYPE_CAVE) {
            
            // Final validation: ensure a path exists from current position to the patrol target
            const path = Pathfinder.findPath(this.col, this.row, targetCol, targetRow, this.world.grid);
            if (path.length > 0) {
                return { col: targetCol, row: targetRow };
            }
        }
    }
    return null; // Failed to find a valid patrol target
}

/**
 * Finds a random valid DIRT tile for an enemy worker to dig within a maximum radius.
 * @param {number} maxRadius - Maximum tile distance from the Queen's location.
 * @param {number} anchorCol - The column of the dig anchor (usually the Queen).
 * @param {number} anchorRow - The row of the dig anchor (usually the Queen).
 * @returns {{col: number, row: number}|null} A tile coordinate object or null if none found.
 * @private
 */
_findRandomDigTarget(maxRadius, anchorCol, anchorRow) {
    const maxTries = Config.DIG_TARGET_MAX_TRIES;

    for (let i = 0; i < maxTries; i++) {
        // Generate random offset within maxRadius
        const offsetCol = Math.floor(Math.random() * (2 * maxRadius + 1)) - maxRadius;
        const offsetRow = Math.floor(Math.random() * (2 * maxRadius + 1)) - maxRadius;

        const targetCol = anchorCol + offsetCol;
        const targetRow = anchorRow + offsetRow;
        
        const dist = Pathfinder.heuristic(anchorCol, anchorRow, targetCol, targetRow);

        // Check if distance is within the required range (0-maxRadius)
        if (dist <= maxRadius) {
            // Check boundaries and if tile is diggable (DIRT)
            if (targetCol >= 0 && targetCol < Config.MAP_WIDTH &&
                targetRow >= 0 && targetRow < Config.MAP_HEIGHT &&
                this.world.grid[targetRow][targetCol] === Config.TILE_TYPE_DIRT) {
                
                // Check if there is an adjacent walkable tile
                if (this.jobManager.findAdjacentWalkable(targetCol, targetRow)) {
                    // Final validation: ensure a path exists from current position to an adjacent tile
                    const adjacentWalkable = this.jobManager.findAdjacentWalkable(targetCol, targetRow);
                    if (adjacentWalkable) {
                        const path = Pathfinder.findPath(this.col, this.row, adjacentWalkable.col, adjacentWalkable.row, this.world.grid);
                        if (path.length > 0) {
                            return { col: targetCol, row: targetRow };
                        }
                    }
                }
            }
        }
    }
    return null; // Failed to find a valid dig target
}


/**
 * Puts the ant into a WAIT state for a random duration.
 * @param {number} minFrames - Minimum number of frames to wait.
 * @param {number} maxFrames - Maximum number of frames to wait.
 * @private
 */
_startWait(minFrames, maxFrames) {
    this.workTimer = Math.floor(Math.random() * (maxFrames - minFrames + 1)) + minFrames;
    this._setState('WAIT');
}
    /**
     * Sets the new state for the ant, logging the transition.
     * @param {string} newState - The new state string.
     * @private
     */
    _setState(newState) {
        if (this.state !== newState) {
            this.state = newState;
        }
    }
    
    /**
     * Checks if a tile at the given coordinates is currently visible (explored).
     * @param {number} c - The column coordinate.
     * @param {number} r - The row coordinate.
     * @returns {boolean} True if visible, false otherwise.
     * @private
     */
    _isTileVisible(c, r) {
        if (c < 0 || c >= Config.MAP_WIDTH || r < 0 || r >= Config.MAP_HEIGHT) {
            return false;
        }
        return this.world.visibilityGrid[r][c] === Config.VISIBILITY_EXPLORED;
    }


/**
 * Renders the ant on the canvas.
 * @param {CanvasRenderingContext2D} ctx - The 2D rendering context of the canvas.
 * @param {number} cameraX - The X-coordinate of the camera.
 * @param {number} cameraY - The Y-coordinate of the camera.
 * @param {number} zoomLevel - The current zoom level.
 */
render(ctx, cameraX, cameraY, zoomLevel) {
        // Fog of War: If the ant's tile is unexplored, do not draw the ant.
        const antCol = Math.floor(this.x / Config.TILE_SIZE);
        const antRow = Math.floor(this.y / Config.TILE_SIZE);

        if (this.world.visibilityGrid[antRow] &&
            this.world.visibilityGrid[antRow][antCol] === Config.VISIBILITY_UNEXPLORED) {
            return;
        }

        ctx.save();
        ctx.translate((this.x - cameraX) * zoomLevel, (this.y - cameraY) * zoomLevel);

        // Apply rotation based on movement direction
        if (this.vx !== 0 || this.vy !== 0) {
            const angle = Math.atan2(this.vy, this.vx);
            ctx.rotate(angle);
        }

        ctx.strokeStyle = '#333333'; // Dark gray for outline
        ctx.lineWidth = Config.STROKE_WIDTH / 2; // Thinner outline

        ctx.fillStyle = this.color;
        const antSize = this.typeData.size * zoomLevel; // Use type-specific size
        if (this.role === 'WORKER') {
            // Draw circle for worker
            ctx.beginPath();
            ctx.arc(0, 0, antSize, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        } else if (this.role === 'SOLDIER') {
            // Draw triangle for soldier
            ctx.beginPath();
            ctx.moveTo(antSize, 0);
            ctx.lineTo(-antSize * Math.cos(Math.PI / 3), -antSize * Math.sin(Math.PI / 3));
            ctx.lineTo(-antSize * Math.cos(Math.PI / 3), antSize * Math.sin(Math.PI / 3));
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        }

        if (this.carryingFood) {
            // Draw a small food indicator dot without glow
            ctx.fillStyle = Config.COLORS.FOOD;
            ctx.beginPath();
            ctx.arc(
                antSize * 0.7, // Offset from center
                -antSize * 0.7, // Offset from center
                antSize * 0.3, // Smaller size for the dot
                0,
                Math.PI * 2
            );
            ctx.fill();
        }
        ctx.restore(); // Restore context to original state (undo translate and rotate)
    }
}