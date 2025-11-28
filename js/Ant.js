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
     */
    constructor(world, jobManager, id, startCol, startRow, type) {
        this.world = world;
        this.jobManager = jobManager;
        this.id = id;
        this.col = startCol;
        this.row = startRow;
        this.x = (startCol * Config.TILE_SIZE) + (Config.TILE_SIZE / 2);
        this.y = (startRow * Config.TILE_SIZE) + (Config.TILE_SIZE / 2);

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
        this.color = typeData.color;
        this.role = typeData.role;

        this.vx = 0; // Velocity X for orientation
        this.vy = 0; // Velocity Y for orientation
        
        this.state = 'IDLE'; // Possible states: 'IDLE', 'MOVING', 'WORKING', 'HAUL', 'PATROL', 'WAIT'
        this.path = []; // Current path to follow
        this.currentPathTarget = null; // The next tile in the path currently moving towards
        this.currentJob = null; // The job this ant is assigned to
        this.workTimer = typeData.workTime; // Timer for 'WORKING' state, now data-driven
        this.carryingFood = false; // True if the ant is carrying food
        this.targetStructure = null; // The target structure (e.g., Queen) for 'HAUL' state
        this.jobCheckCooldown = 0; // Timer for checking new jobs in IDLE state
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
            this.state = 'MOVING';
            return true;
        } else {
            this.currentPathTarget = null;
            // If there was a current job, unassign it as the path is blocked
            if (this.currentJob) {
                this.jobManager.unassignJob(this.currentJob);
                this.currentJob = null;
            }
            this.state = 'IDLE';
            return false; // Path not found (removed console log)
        }
    }

    /**
     * Updates the ant's state and behavior based on its current state.
     */
    update() {
        switch (this.state) {
            case 'IDLE':
                if (this.jobCheckCooldown <= 0) {
                    if (this.role === 'SOLDIER') {
                        // 1. Soldiers prioritize ATTACK jobs
                        const jobAssignment = this.jobManager.getJob(this);
                        if (jobAssignment) {
                            this.currentJob = jobAssignment.job;
                            this.targetStructure = jobAssignment.job.target;
                            if (this.moveTo(jobAssignment.adjacentTile.col, jobAssignment.adjacentTile.row)) {
                                this.state = 'MOVING'; // Will transition to ATTACK when near target
                            } else {
                                // If attack job is unreachable, drop the job and try patrol/new job
                                // Attack jobs are multi-assignable, so we don't unassign in the manager.
                                this.currentJob = null;
                            }
                        }
                        
                        // 2. If no Attack Job, begin Patrol
                        if (!this.currentJob) {
                            const target = this._findPatrolTarget(10); // Search radius 10 tiles
                            if (target) {
                                if (this.moveTo(target.col, target.row)) {
                                    this.state = 'PATROL';
                                } else {
                                    this._startWait(30, 60); // Failed pathfinding, wait and try again
                                }
                            } else {
                                this._startWait(30, 60); // No valid target found, wait and try again
                            }
                        }
                    } else if (this.role === 'WORKER') {
                        if (this.carryingFood) {
                            this.state = 'HAUL';
                            this.targetStructure = Game.getQueen();
                            if (this.targetStructure) {
                                const adjacentWalkable = this.jobManager.findAdjacentWalkable(this.targetStructure.c, this.targetStructure.r);
                                if (adjacentWalkable && this.moveTo(adjacentWalkable.col, adjacentWalkable.row)) {
                                    this.state = 'MOVING';
                                } else {
                                    this.carryingFood = false;
                                    this.targetStructure = null;
                                    this.state = 'IDLE';
                                }
                            } else {
                                this.carryingFood = false;
                                this.state = 'IDLE';
                            }
                        } else {
                            // Look for jobs (FOOD/DIG)
                            const jobAssignment = this.jobManager.getJob(this);
                            if (jobAssignment) {
                                this.currentJob = jobAssignment.job;
                                if (this.moveTo(jobAssignment.adjacentTile.col, jobAssignment.adjacentTile.row)) {
                                    this.state = 'MOVING';
                                } else {
                                    this.jobManager.unassignJob(this.currentJob);
                                    this.currentJob = null;
                                }
                            }
                        }
                    }
                    this.jobCheckCooldown = Config.ANT_JOB_CHECK_COOLDOWN;
                } else {
                    this.jobCheckCooldown--;
                }
                break;

            case 'PATROL':
            case 'MOVING':
                // If currentPathTarget is null (e.g., reached previous segment, or path just started)
                if (!this.currentPathTarget) {
                    // Try to get the next segment from the path
                    if (this.path.length > 0) {
                        this.currentPathTarget = this.path.shift();
                    } else {
                        // Path completed. Determine next state based on goal.
                        if (this.currentJob) {
                            // Worker finished moving towards a job
                            const dx = Math.abs(this.col - this.currentJob.c);
                            const dy = Math.abs(this.row - this.currentJob.r);
                            if ((dx === 1 && dy === 0) || (dx === 0 && dy === 1)) {
                                this.state = 'WORKING';
                                this.workTimer = this.typeData.workTime; // Use type-specific work time
                            } else {
                                this.jobManager.unassignJob(this.currentJob);
                                this.currentJob = null;
                                this.state = 'IDLE';
                            }
                        } else if (this.targetStructure) {
                            const dx = Math.abs(this.col - this.targetStructure.c);
                            const dy = Math.abs(this.row - this.targetStructure.r);
                            if ((dx === 1 && dy === 0) || (dx === 0 && dy === 1) || (dx === 0 && dy === 0)) {
                                if (this.carryingFood) {
                                    this.targetStructure.depositFood(1);
                                    this.carryingFood = false;
                                    this.targetStructure = null;
                                    this.state = 'IDLE';
                                }
                            } else {
                                this.targetStructure = null;
                                this.state = 'IDLE';
                            }
                        } else if (this.currentJob && this.currentJob.type === Config.JOB_TYPE_ATTACK) {
                            // Soldier reached attack position
                            this.targetStructure = this.currentJob.target;
                            this.state = 'ATTACK';
                        } else {
                            // Finished moving towards a structure (HAUL) or general MOVING
                            this.state = 'IDLE';
                        }
                        return;
                    }
                }
                
                // If in PATROL state and path finished, transition to WAIT
                if (this.state === 'PATROL' && !this.currentPathTarget && this.path.length === 0) {
                    this._startWait(120, 180); // Wait longer after reaching patrol destination
                    return;
                }
                // If MOVING state finished and no specific target, go IDLE
                if (this.state === 'MOVING' && !this.currentPathTarget && this.path.length === 0) {
                    this.state = 'IDLE';
                    return;
                }

                // If currentPathTarget is STILL null after attempting to retrieve a new segment, something is fundamentally wrong.
                if (!this.currentPathTarget) {
                    console.error("Ant in MOVING state with null currentPathTarget and empty path. This should not happen. Transitioning to IDLE.");
                    this.state = 'IDLE';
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
                    this.state = 'IDLE';
                }
                break;

            case 'ATTACK':
                // Soldier behavior: keep attacking until target is dead or unreachable
                if (this.targetStructure && !this.targetStructure.dead) {
                    const dx = Math.abs(this.col - this.targetStructure.c);
                    const dy = Math.abs(this.row - this.targetStructure.r);
                    const adjacent = (dx === 1 && dy === 0) || (dx === 0 && dy === 1);

                    if (adjacent) {
                        // Target is adjacent and alive, attack on timer
                        this.workTimer--;
                        if (this.workTimer <= 0) {
                            this.targetStructure.takeDamage(this.typeData.attackDamage || 1); // Deal 1 damage by default
                            this.workTimer = this.typeData.attackSpeed || 15; // Reset attack timer
                        }
                    } else {
                        // Target moved away, or was somehow not adjacent. Re-path to attack position.
                        const adjacentWalkable = this.jobManager.findAdjacentWalkable(this.targetStructure.c, this.targetStructure.r);
                        if (adjacentWalkable && this.moveTo(adjacentWalkable.col, adjacentWalkable.row)) {
                            // Successfully initiated move, state is now MOVING. Keep currentJob and targetStructure reference.
                        } else {
                            // Cannot reach target, drop the job and go IDLE
                            this.jobManager.removeAttackJob(this.targetStructure);
                            this.targetStructure = null;
                            this.currentJob = null;
                            this.state = 'IDLE';
                        }
                    }
                } else {
                    // Target is dead or gone
                    if (this.targetStructure) { // Only try to remove job if target was set
                        this.jobManager.removeAttackJob(this.targetStructure);
                    }
                    this.targetStructure = null;
                    this.currentJob = null;
                    this.state = 'IDLE';
                }
                break;

            case 'WORKING':
                this.workTimer--;
                if (this.workTimer <= 0) {
                    if (this.currentJob) {
                        const digResult = this.world.dig(this.currentJob.c, this.currentJob.r);
                        
                        if (digResult === 'FOOD') {
                            this.carryingFood = true;
                            this.targetStructure = Game.getQueen(); // Set target to Queen
                            this.state = 'HAUL';
                            this.jobManager.removeJob(this.currentJob.c, this.currentJob.r, this.currentJob.type); // Remove food job
                        } else if (digResult === 'DIRT') {
                            this.state = 'IDLE';
                            this.jobManager.removeJob(this.currentJob.c, this.currentJob.r, this.currentJob.type); // Remove dig job
                        } else {
                            // Dig failed (e.g., tile was already dug by another ant or became bedrock)
                            // Unassign, but don't remove the job in case it's still valid for another ant.
                            this.jobManager.unassignJob(this.currentJob);
                            this.state = 'IDLE';
                        }
                        this.currentJob = null; // Always clear current job after attempting to complete it
                    } else {
                        this.state = 'IDLE';
                    }
                }
                break;

            case 'HAUL':
                const queen = Game.getQueen();
                if (!queen) {
                    this.state = 'IDLE';
                    this.carryingFood = false;
                    return;
                }

                // Calculate distance to the Queen in pixels
                const queenPixelX = (queen.c * Config.TILE_SIZE) + (Config.TILE_SIZE / 2);
                const queenPixelY = (queen.r * Config.TILE_SIZE) + (Config.TILE_SIZE / 2);

                const distToQueen = Math.sqrt(
                    Math.pow(this.x - queenPixelX, 2) +
                    Math.pow(this.y - queenPixelY, 2)
                );

                if (distToQueen < Config.TILE_SIZE * 0.75) { // If close enough (within ~0.75 tile size)
                    queen.depositFood(1);
                    this.carryingFood = false;
                    this.targetStructure = null;
                    this.state = 'IDLE';
                } else {
                    // If not close enough, ensure it's still moving towards the queen
                    // This logic is mostly handled by MOVING state when target is set
                    // We need to make sure the ant has a path to the queen.
                    if (!this.currentPathTarget || (this.currentPathTarget.col !== queen.c || this.currentPathTarget.row !== queen.r)) {
                         const adjacentWalkable = this.jobManager.findAdjacentWalkable(queen.c, queen.r);
                         if (adjacentWalkable && this.moveTo(adjacentWalkable.col, adjacentWalkable.row)) {
                             // Successfully initiated move to queen
                         } else {
                             // Cannot path to queen, drop food and go idle for now
                             this.carryingFood = false;
                             this.targetStructure = null;
                             this.state = 'IDLE';
                         }
                    }
                }
                break;
        }
    }

// --- Utility Methods ---

/**
 * Finds a random valid sky tile for a soldier to patrol to within a given radius of the Queen.
 * @param {number} radius - The maximum tile distance from the Queen's location.
 * @returns {{col: number, row: number}|null} A tile coordinate object or null if none found.
 * @private
 */
_findPatrolTarget(radius) {
    const queen = Game.getQueen();
    if (!queen) return null;

    const maxTries = 50;
    const queenCol = queen.c;
    const queenRow = queen.r;

    for (let i = 0; i < maxTries; i++) {
        // Generate random offset within radius
        const offsetCol = Math.floor(Math.random() * (2 * radius + 1)) - radius;
        const offsetRow = Math.floor(Math.random() * (2 * radius + 1)) - radius;

        const targetCol = queenCol + offsetCol;
        const targetRow = queenRow + offsetRow;

        // Check boundaries and if tile is walkable (sky)
        if (targetCol >= 0 && targetCol < Config.MAP_WIDTH &&
            targetRow >= 0 && targetRow < Config.MAP_HEIGHT &&
            this.world.grid[targetRow][targetCol] === Config.TILE_TYPE_SKY) {
            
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
 * Puts the ant into a WAIT state for a random duration.
 * @param {number} minFrames - Minimum number of frames to wait.
 * @param {number} maxFrames - Maximum number of frames to wait.
 * @private
 */
_startWait(minFrames, maxFrames) {
    this.workTimer = Math.floor(Math.random() * (maxFrames - minFrames + 1)) + minFrames;
    this.state = 'WAIT';
}


/**
 * Renders the ant on the canvas.
 * @param {CanvasRenderingContext2D} ctx - The 2D rendering context of the canvas.
 * @param {number} cameraX - The X-coordinate of the camera.
 * @param {number} cameraY - The Y-coordinate of the camera.
 * @param {number} zoomLevel - The current zoom level.
 */
render(ctx, cameraX, cameraY, zoomLevel) {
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