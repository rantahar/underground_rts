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

    static SKY_ROWS = 5; // Blocking above-ground area
    static CAVE_ROWS = 1; // Top layer of navigable underground space
    static BEDROCK_ROWS = 6;

    static TILE_TYPE_SKY = 0;
    static TILE_TYPE_DIRT = 1;
    static TILE_TYPE_BEDROCK = 2;
    static TILE_TYPE_FOOD = 3;
    static TILE_TYPE_CAVE = 4; // Navigable air/space

    // Visibility Constants for Fog of War
    static VISIBILITY_UNEXPLORED = 0;
    static VISIBILITY_EXPLORED = 1;
    static FOG_COLOR = '#000000';
    static FOG_RADIUS = 3; // Chebyshev distance for unit sight
    
    static INITIAL_FOOD_AMOUNT = 50; // New constant: Food tiles start with 50 units
    static FOOD_DIG_AMOUNT = 1; // Units collected per dig action

    static COLORS = {
        SKY: '#87CEEB',    // Sky Blue (Blocking background)
        CAVE: '#4A2C2A',   // Very dark brown (Navigable underground space)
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
        ENEMY_WORKER: '#9370DB', // Medium Purple
        ENEMY_SOLDIER: '#800000',// Maroon
        ATTACK_MARKER: '#FF4500', // OrangeRed for attack target reticle
    };

    static RETICLE_SIZE = 26; // Size of the attack target reticle (half width/height), increased by 10% from 20 for visibility
    static STROKE_WIDTH = 2;

    static CAMERA_SPEED = 5; // Pixels per frame when panning
    static CAVE_DENSITY = 0.05; // Percentage of dirt tiles that become air pockets

    static DEFAULT_ZOOM = 1.0;
    static MIN_ZOOM = 0.5;
    static MAX_ZOOM = 2.0;
    static ZOOM_SPEED = 0.1;

    static PANNING_THRESHOLD = 5; // Pixels
    static ANT_COLOR_IDLE = '#88c0d0';    // Cyan, using worker color
    static ANT_COLOR_MOVING = '#88c0d0'; // Cyan
    static ANT_COLOR_WORKING = '#bf616a'; // Red, using soldier color
 
    // Team Definitions
    static TEAM_PLAYER = 'PLAYER';
    static TEAM_ENEMY = 'ENEMY';

    static JOB_TYPE_DIG = 'DIG';
    static JOB_TYPE_FOOD = 'FOOD'; // New job type for collecting food
    static JOB_TYPE_ATTACK = 'ATTACK'; // New job type for attacking targets
    static JOB_TYPE_EXPLORE = 'EXPLORE'; // New job type for scouting unexplored areas
    static JOB_MARKER_COLOR = 'rgba(255, 255, 255, 0.5)'; // White Dashed Line
    // AI/Unit Behavior Constants
    static DEFAULT_PATROL_RADIUS = 6;
    static ENEMY_DIG_MAX_RADIUS = 15;
    static EXPLORE_SCOUT_DURATION = 30;
    static MIN_IDLE_WAIT_FRAMES = 30;
    static MAX_IDLE_WAIT_FRAMES = 60;
    static MIN_PATROL_WAIT_FRAMES = 120;
    static MAX_PATROL_WAIT_FRAMES = 180;
    static UNIT_ATTACK_RANGE = 1;
    static GUARD_PATROL_RADIUS = 2;
    static GUARD_PATROL_MAX_TRIES = 10;
    static PATROL_TARGET_MAX_TRIES = 50;
    static DIG_TARGET_MAX_TRIES = 50;
    static JOB_STEAL_THRESHOLD = 0.5;
    static SPAWN_LOCATION_MAX_TRIES = 100;
    
    static TILES_PER_ANT = 5; // Space required per unit
    static ANT_JOB_CHECK_COOLDOWN = 10; // Frames an idle ant waits before checking for a new job
    static QUEEN_LOG_COOLDOWN = 60; // Frames between queen log messages (approx 1 second at 60 FPS)

    // AI Configuration
    static AI_FOOD_COOLDOWN = 180; // Frames between AI passive food gain
    static AI_FOOD_AMOUNT = 1; // Amount of food gained per cooldown tick
}