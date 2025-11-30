// js/Pathfinder.js
/**
 * Implements the A* pathfinding algorithm to find paths for ants within the game world grid.
 * @class
 */
class Pathfinder {
    /**
     * Finds the shortest path between two points on the grid using the A* algorithm.
     * @param {number} startCol - Starting column.
     * @param {number} startRow - Starting row.
     * @param {number} endCol - Ending column.
     * @param {number} endRow - Ending row.
     * @param {Array<Array<number>>} grid - The game world grid.
     * @returns {Array<Object>} An array of path segments, each with a 'col' and 'row', or an empty array if no path is found.
     */
    static findPath(startCol, startRow, endCol, endRow, grid) {
        // A* algorithm implementation
        // Node structure: { col, row, g, h, f, parent }
        const openSet = [];
        const closedSet = new Set();
        const startNode = { col: startCol, row: startRow, g: 0, h: Pathfinder.heuristic(startCol, startRow, endCol, endRow), f: 0, parent: null };
        startNode.f = startNode.g + startNode.h;
        openSet.push(startNode);

        while (openSet.length > 0) {
            // Sort openSet by f-score and pick the lowest
            openSet.sort((a, b) => a.f - b.f);
            const currentNode = openSet.shift();

            if (currentNode.col === endCol && currentNode.row === endRow) {
                return Pathfinder.reconstructPath(currentNode);
            }

            closedSet.add(`${currentNode.col},${currentNode.row}`);

            const neighbors = Pathfinder.getNeighbors(currentNode.col, currentNode.row, grid);
            for (const neighbor of neighbors) {
                if (closedSet.has(`${neighbor.col},${neighbor.row}`)) {
                    continue;
                }

                const tentativeG = currentNode.g + 1; // Assuming cost of 1 to move to adjacent tile

                let existingNeighbor = openSet.find(n => n.col === neighbor.col && n.row === neighbor.row);

                if (!existingNeighbor) {
                    existingNeighbor = { col: neighbor.col, row: neighbor.row, g: tentativeG, h: Pathfinder.heuristic(neighbor.col, neighbor.row, endCol, endRow), f: 0, parent: currentNode };
                    existingNeighbor.f = existingNeighbor.g + existingNeighbor.h;
                    openSet.push(existingNeighbor);
                } else if (tentativeG < existingNeighbor.g) {
                    existingNeighbor.g = tentativeG;
                    existingNeighbor.f = existingNeighbor.g + existingNeighbor.h;
                    existingNeighbor.parent = currentNode;
                }
            }
        }
        return []; // No path found
    }

    /**
     * Calculates the Manhattan distance heuristic between two points.
     * Used in the A* algorithm to estimate the cost from a node to the goal.
     * @param {number} col1 - Column of the first point.
     * @param {number} row1 - Row of the first point.
     * @param {number} col2 - Column of the second point.
     * @param {number} row2 - Row of the second point.
     * @returns {number} The Manhattan distance.
     */
    static heuristic(col1, row1, col2, row2) {
        // Manhattan distance
        return Math.abs(col1 - col2) + Math.abs(row1 - row2);
    }

    /**
     * Gets the walkable (cave) neighbors of a given tile.
     * @param {number} col - The column of the tile.
     * @param {number} row - The row of the tile.
     * @param {Array<Array<number>>} grid - The game world grid.
     * @returns {Array<Object>} An array of neighbor tile objects, each with 'col' and 'row'.
     */
    static getNeighbors(col, row, grid) {
        const neighbors = [];
        const directions = [
            { dc: 0, dr: -1 }, // Up
            { dc: 0, dr: 1 },  // Down
            { dc: -1, dr: 0 }, // Left
            { dc: 1, dr: 0 }   // Right
        ];

        for (const dir of directions) {
            const newCol = col + dir.dc;
            const newRow = row + dir.dr;

            if (newCol >= 0 && newCol < Config.MAP_WIDTH &&
                newRow >= 0 && newRow < Config.MAP_HEIGHT &&
                grid[newRow][newCol] === Config.TILE_TYPE_CAVE) {
                neighbors.push({ col: newCol, row: newRow });
            }
        }
        return neighbors;
    }

    /**
     * Reconstructs the path from a goal node by backtracking through its parent nodes.
     * @param {Object} node - The goal node of the path.
     * @returns {Array<Object>} An array of path segments from start to end.
     */
    static reconstructPath(node) {
        const path = [];
        let currentNode = node;
        while (currentNode) {
            path.push({ col: currentNode.col, row: currentNode.row });
            currentNode = currentNode.parent;
        }
        return path.reverse();
    }

    /**
     * Checks if two tiles are adjacent (horizontally or vertically).
     * @param {number} col1 - Column of the first tile.
     * @param {number} row1 - Row of the first tile.
     * @param {number} col2 - Column of the second tile.
     * @param {number} row2 - Row of the second tile.
     * @returns {boolean} True if the tiles are adjacent, false otherwise.
     */
    static isAdjacent(col1, row1, col2, row2) {
        const dx = Math.abs(col1 - col2);
        const dy = Math.abs(row1 - row2);
        return (dx === 1 && dy === 0) || (dx === 0 && dy === 1);
    }
}