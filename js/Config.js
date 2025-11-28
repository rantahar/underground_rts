// js/Config.js
/**
 * Configuration class for various game parameters,
 * including tile sizes, map dimensions, colors, and ant behavior.
 * @class
 */
class Config {
    static TILE_SIZE = 32;
    static MAP_WIDTH = 100; // in tiles
    static MAP_HEIGHT = 60; // in tiles

    static SKY_ROWS = 5;
    static BEDROCK_ROWS = 2;

    static TILE_TYPE_SKY = 0;
    static TILE_TYPE_DIRT = 1;
    static TILE_TYPE_BEDROCK = 2;
    static TILE_TYPE_FOOD = 3;

    static COLORS = {
        SKY: '#87CEEB',    // Sky Blue (for background)
        GRID_LINE: '#8B5A2B', // DIRT_BORDER: Darker brown for the grid lines
        DIRT: '#A0522D',   // Sienna (or SaddleBrown)
        DIRT_STROKE: '#5D4037',// Darker brown for the grid lines
        BEDROCK: '#2F4F4F',// Dark Slate Gray
        FOOD: '#FFD700',   // Gold
        QUEEN: '#b48ead',  // Player Queen
        ENEMY_QUEEN: '#8A0303', // Dark Red for Enemy Queen
        ENEMY_QUEEN_STROKE: '#FF0000', // Bright Red for Enemy Outline
        WORKER: '#F0F8FF', // AliceBlue (or White)
        SOLDIER: '#FF6347',// Tomato Red
    };

    static STROKE_WIDTH = 2;

    static CAMERA_SPEED = 5; // Pixels per frame when panning
    static CAVE_DENSITY = 0.15; // Percentage of dirt tiles that become air pockets

    static DEFAULT_ZOOM = 1.0;
    static MIN_ZOOM = 0.5;
    static MAX_ZOOM = 2.0;
    static ZOOM_SPEED = 0.1;

    static PANNING_THRESHOLD = 5; // Pixels
    static ANT_COLOR_IDLE = '#88c0d0';    // Cyan, using worker color
    static ANT_COLOR_MOVING = '#88c0d0'; // Cyan
    static ANT_COLOR_WORKING = '#bf616a'; // Red, using soldier color


    static JOB_TYPE_DIG = 'DIG';
    static JOB_TYPE_FOOD = 'FOOD'; // New job type for collecting food
    static JOB_TYPE_ATTACK = 'ATTACK'; // New job type for attacking targets
    static JOB_MARKER_COLOR = 'rgba(255, 255, 255, 0.5)'; // White Dashed Line
    static TILES_PER_ANT = 5; // Space required per unit
    static ANT_JOB_CHECK_COOLDOWN = 10; // Frames an idle ant waits before checking for a new job
    static QUEEN_LOG_COOLDOWN = 60; // Frames between queen log messages (approx 1 second at 60 FPS)
}