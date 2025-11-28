// js/Input.js
/**
 * Handles all user input for the game, including mouse clicks, drags, and wheel events,
 * translating them into game actions like camera movement and job creation.
 * @class
 */
class Input {
    /**
     * Creates an instance of Input.
     * @param {HTMLCanvasElement} canvas - The HTML canvas element to attach event listeners to.
     * @param {World} world - The game world instance for camera control.
     * @param {JobManager} jobManager - The job manager instance for creating new jobs.
     */
    constructor(canvas, world, jobManager) {
        this.canvas = canvas;
        this.world = world;
        this.jobManager = jobManager; // New: JobManager instance
        this.game = null; // Will be set by Game.js

        this.isDragging = false;
        this.isRightClicking = false;
        this.isAddingJobs = false; // New flag for left-click/drag to add jobs
        this.dragStartX = 0;
        this.dragStartY = 0;
        this.lastMouseX = 0;
        this.lastMouseY = 0;

        this.canvas.addEventListener('mousedown', this.handleMouseDown.bind(this));
        this.canvas.addEventListener('mousemove', this.handleMouseMove.bind(this));
        this.canvas.addEventListener('contextmenu', this.handleContextMenu.bind(this));
        this.canvas.addEventListener('wheel', this.handleMouseWheel.bind(this));

        // Listen for mouseup and mouseleave on the window to ensure drag state is reset
        // even if the mouse is released outside the canvas.
        window.addEventListener('mouseup', this.handleMouseUp.bind(this));
        this.canvas.addEventListener('mouseleave', this.handleMouseLeave.bind(this));
    }

    handleMouseDown(event) {
        event.preventDefault(); // Prevent default browser behavior
        if (event.button === 0) { // Left click
            this.isAddingJobs = true;
            this.addJobAtMouse(event);
        } else if (event.button === 2) { // Right click
            this.isRightClicking = true;
            this.dragStartX = event.clientX;
            this.dragStartY = event.clientY;
            this.lastMouseX = event.clientX;
            this.lastMouseY = event.clientY;
        }
    }

    handleMouseMove(event) {
        if (this.isAddingJobs) { // If left mouse button is down, continue adding jobs
            this.addJobAtMouse(event);
        } else if (this.isRightClicking) {
            const currentMouseX = event.clientX;
            const currentMouseY = event.clientY;
            const distMoved = Math.sqrt(
                Math.pow(currentMouseX - this.dragStartX, 2) +
                Math.pow(currentMouseY - this.dragStartY, 2)
            );

            if (distMoved > Config.PANNING_THRESHOLD) {
                this.isDragging = true;
            }

            if (this.isDragging) {
                const dx = currentMouseX - this.lastMouseX;
                const dy = currentMouseY - this.lastMouseY;
                this.world.moveCamera(-dx, -dy); // Invert movement for panning
            }
            this.lastMouseX = currentMouseX;
            this.lastMouseY = currentMouseY;
        }
    }

    handleMouseUp(event) {
        if (event.button === 0) { // Left click
            this.isAddingJobs = false;
        } else if (event.button === 2) { // Right click
            if (this.isRightClicking && !this.isDragging) {
                // If not dragging, process as a click
                this.handleRightClickAction(event);
            }
            this.isRightClicking = false;
            this.isDragging = false;
        }
    }

    /**
     * Handles mouse leaving the canvas, which should release any active drag operations.
     */
    handleMouseLeave() {
        if (this.isRightClicking) {
            this.isRightClicking = false;
            this.isDragging = false;
        }
        if (this.isAddingJobs) {
            this.isAddingJobs = false;
        }
    }

    handleContextMenu(event) {
        event.preventDefault(); // Prevent right-click context menu
    }

    handleMouseWheel(event) {
        event.preventDefault(); // Prevent page scrolling

        const zoomAmount = event.deltaY > 0 ? -Config.ZOOM_SPEED : Config.ZOOM_SPEED;
        
        const { mouseX, mouseY } = this.getMouseCanvasCoords(event);
        this.world.zoom(zoomAmount, mouseX, mouseY);
    }

    getMouseCanvasCoords(event) {
        const rect = this.canvas.getBoundingClientRect();
        const mouseX = event.clientX - rect.left;
        const mouseY = event.clientY - rect.top;
        return { mouseX, mouseY };
    }

    getTileCoords(event) {
        const { mouseX, mouseY } = this.getMouseCanvasCoords(event);
        const worldX = (mouseX / this.world.zoomLevel) + this.world.cameraX;
        const worldY = (mouseY / this.world.zoomLevel) + this.world.cameraY;
        const tileX = Math.floor(worldX / Config.TILE_SIZE);
        const tileY = Math.floor(worldY / Config.TILE_SIZE);
        return { col: tileX, row: tileY };
    }

    addJobAtMouse(event) {
        const { col, row } = this.getTileCoords(event);
        const tileType = this.world.grid[row][col];

        if (tileType === Config.TILE_TYPE_DIRT) {
            this.jobManager.addJob(col, row, Config.JOB_TYPE_DIG);
        } else if (tileType === Config.TILE_TYPE_FOOD) {
            this.jobManager.addJob(col, row, Config.JOB_TYPE_FOOD);
        }
    }
    
    /**
     * Handles right-click action: create ATTACK job if enemy structure is targeted.
     * @param {MouseEvent} event - The mouse event.
     */
    handleRightClickAction(event) {
        const { col, row } = this.getTileCoords(event);

        // 1. Check if an enemy structure exists at these coordinates
        const enemyStructure = Game.getStructures().find(
            s => s.c === col && s.r === row && s.team === 'ENEMY' && !s.dead
        );

        if (enemyStructure) {
            this.jobManager.addAttackJob(enemyStructure);
        }
    }
}