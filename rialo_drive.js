// Alias for Matter.js modules
const Engine = Matter.Engine,
      Render = Matter.Render,
      World = Matter.World,
      Bodies = Matter.Bodies,
      Composite = Matter.Composite,
      Events = Matter.Events,
      Body = Matter.Body;

// Global Game State
const GAME_STATE = {
    RUNNING: 0,
    PAUSED: 1,
    GAMEOVER: 2
};
let currentState = GAME_STATE.RUNNING;
let score = 0;

// Game variables and Matter.js setup
const canvas = document.getElementById('gameCanvas');
const engine = Engine.create();
const world = engine.world;
const render = Render.create({
    canvas: canvas,
    engine: engine,
    options: {
        width: canvas.width,
        height: canvas.height,
        wireframes: false,
        background: '#f5f0e3',
    }
});

// --- RIALO THEME COLORS ---
const RIALO_BLACK = '#000000';
const TERRAIN_COLOR = '#4a3d34'; 
const WHEEL_COLOR = '#333333';
const PLAYER_CAR_COLOR = RIALO_BLACK;

// --- AI CAR COLORS (Rival Cars) ---
const AI_CAR_COLORS = ['#ff6600', '#0099ff']; // Orange and Blue

// --- DOM ELEMENTS ---
const forwardButton = document.getElementById('forwardButton');
const reverseButton = document.getElementById('reverseButton');
const pauseButton = document.getElementById('pauseButton');
const restartButton = document.getElementById('restartButton');
const resumeButton = document.getElementById('resumeButton');
const overlay = document.getElementById('overlay');
const overlayText = document.getElementById('overlay-text');
const scoreDisplay = document.getElementById('score-display');
const finalScore = document.getElementById('final-score');

// --- CAR ARRAYS AND CONTROL ---
const cars = [];
let playerCar; // Reference to the player's car composite
let isMovingForward = false;
let isMovingReverse = false;
const TORQUE_BASE = 0.04;


// --- CAR CREATION FUNCTION ---
function createCar(x, y, color, isPlayerControlled) {
    const body = Bodies.rectangle(x, y - 10, 80, 30, {
        chamfer: { radius: 10 },
        density: 0.002,
        label: isPlayerControlled ? 'playerCarBody' : 'aiCarBody',
        render: { fillStyle: color }
    });

    const frontWheel = Bodies.circle(x + 30, y + 15, 15, { friction: 0.8, frictionAir: 0.01, render: { fillStyle: WHEEL_COLOR } });
    const rearWheel = Bodies.circle(x - 30, y + 15, 15, { friction: 0.8, frictionAir: 0.01, render: { fillStyle: WHEEL_COLOR } });

    const wheelConstraintFront = Matter.Constraint.create({
        bodyA: body, pointA: { x: 30, y: 15 }, bodyB: frontWheel, stiffness: 0.3, length: 0
    });
    const wheelConstraintRear = Matter.Constraint.create({
        bodyA: body, pointA: { x: -30, y: 15 }, bodyB: rearWheel, stiffness: 0.3, length: 0
    });

    const carComposite = Composite.create({ label: 'Car', isPlayer: isPlayerControlled });
    Composite.add(carComposite, [body, frontWheel, rearWheel, wheelConstraintFront, wheelConstraintRear]);

    World.add(world, carComposite);
    cars.push({
        composite: carComposite,
        body: body,
        rearWheel: rearWheel,
        isPlayer: isPlayerControlled,
        aiSpeed: isPlayerControlled ? 0 : TORQUE_BASE * (1 + Math.random() * 0.5) // Set base speed for AI
    });
    
    return carComposite;
}


// --- TERRAIN GENERATION (Flat Road with Obstacles) ---
const terrainBodies = [];
const TERRAIN_SEGMENT_WIDTH = 50;
const TERRAIN_FLAT_Y = canvas.height - 50; // The standard road level
const TERRAIN_DEPTH = 300; 
let lastTerrainX = 0;

function generateTerrain(segments) {
    let currentX = lastTerrainX;

    for (let i = 0; i < segments; i++) {
        currentX += TERRAIN_SEGMENT_WIDTH;
        
        // 1. Create the main road block
        const ground = Bodies.rectangle(
            currentX,
            TERRAIN_FLAT_Y + TERRAIN_DEPTH / 2, 
            TERRAIN_SEGMENT_WIDTH,
            TERRAIN_DEPTH,
            {
                isStatic: true,
                friction: 0.9,
                render: { fillStyle: TERRAIN_COLOR }
            }
        );
        World.add(world, ground);
        terrainBodies.push(ground);

        // 2. Add random small obstacles on the road
        if (Math.random() < 0.1) { // 10% chance to add a small box obstacle
            const obstacle = Bodies.rectangle(currentX, TERRAIN_FLAT_Y - 20, 20, 20, {
                isStatic: true,
                render: { fillStyle: RIALO_BLACK }
            });
            World.add(world, obstacle);
            terrainBodies.push(obstacle);
        }
    }
    lastTerrainX = currentX;
}


// --- GAME MANAGEMENT FUNCTIONS ---

function initGame() {
    // Reset state
    currentState = GAME_STATE.RUNNING;
    score = 0;
    
    // Clear world, terrain, and cars
    World.clear(world, false);
    terrainBodies.length = 0;
    cars.length = 0; // Clear the cars array
    
    // Add bounds (invisible walls)
    World.add(world, [
        Bodies.rectangle(canvas.width / 2, 0, canvas.width, 50, { isStatic: true, render: { visible: false } }), // Top
        Bodies.rectangle(0, canvas.height / 2, 50, canvas.height, { isStatic: true, render: { visible: false } }) // Left
    ]);

    // Create cars (Player car first, then AI rivals)
    playerCar = createCar(100, TERRAIN_FLAT_Y - 30, PLAYER_CAR_COLOR, true); // Rialo Player Car
    createCar(100, TERRAIN_FLAT_Y - 100, AI_CAR_COLORS[0], false); // AI Car 1 (Starts slightly higher)
    createCar(100, TERRAIN_FLAT_Y - 170, AI_CAR_COLORS[1], false); // AI Car 2
    
    // Generate initial terrain
    lastTerrainX = 0;
    generateTerrain(100); 
    
    // Reset UI
    overlay.style.display = 'none';
    resumeButton.style.display = 'none';
    forwardButton.disabled = false;
    reverseButton.disabled = false;
    pauseButton.disabled = false;
}

function gameOver() {
    if (currentState === GAME_STATE.GAMEOVER) return;
    currentState = GAME_STATE.GAMEOVER;
    
    // Stop controls
    isMovingForward = false;
    isMovingReverse = false;
    forwardButton.disabled = true;
    reverseButton.disabled = true;
    pauseButton.disabled = true;

    // Display Game Over screen
    overlayText.textContent = 'GAME OVER';
    finalScore.textContent = Math.floor(score);
    resumeButton.style.display = 'none';
    overlay.style.display = 'flex';
}

function togglePause() {
    if (currentState === GAME_STATE.GAMEOVER) return;

    if (currentState === GAME_STATE.RUNNING) {
        currentState = GAME_STATE.PAUSED;
        overlayText.textContent = 'PAUSED';
        resumeButton.style.display = 'inline-block';
        overlay.style.display = 'flex';
        // Visually disable controls
        forwardButton.disabled = true;
        reverseButton.disabled = true;
        pauseButton.disabled = true;
    } else if (currentState === GAME_STATE.PAUSED) {
        currentState = GAME_STATE.RUNNING;
        overlay.style.display = 'none';
        // Re-enable controls
        forwardButton.disabled = false;
        reverseButton.disabled = false;
        pauseButton.disabled = false;
    }
}


// --- CONTROLS AND EVENT LISTENERS ---

// Control event bindings
const bindControl = (element, stateName) => {
    const start = () => window[stateName] = true;
    const end = () => window[stateName] = false;
    element.addEventListener('touchstart', start);
    element.addEventListener('touchend', end);
    element.addEventListener('mousedown', start);
    element.addEventListener('mouseup', end);
};

bindControl(forwardButton, 'isMovingForward');
bindControl(reverseButton, 'isMovingReverse');

// UI Button bindings
pauseButton.addEventListener('click', togglePause);
resumeButton.addEventListener('click', togglePause);
restartButton.addEventListener('click', initGame);

// Keyboard controls (Right/D for Forward, Left/A for Reverse)
document.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight' || event.key === 'd') { isMovingForward = true; }
    if (event.key === 'ArrowLeft' || event.key === 'a') { isMovingReverse = true; }
    if (event.key === 'p' || event.key === 'P') { togglePause(); }
});
document.addEventListener('keyup', (event) => {
    if (event.key === 'ArrowRight' || event.key === 'd') { isMovingForward = false; }
    if (event.key === 'ArrowLeft' || event.key === 'a') { isMovingReverse = false; }
});


// --- GAME LOOP ---
Events.on(engine, 'beforeUpdate', () => {
    if (currentState !== GAME_STATE.RUNNING) {
        return;
    }

    // Iterate through all cars (Player + AI)
    cars.forEach(car => {
        const rearWheel = car.rearWheel;
        
        if (car.isPlayer) {
            // PLAYER CAR CONTROL
            if (isMovingForward) {
                Body.setAngularVelocity(rearWheel, rearWheel.angularVelocity + TORQUE_BASE);
            }
            if (isMovingReverse) {
                Body.setAngularVelocity(rearWheel, rearWheel.angularVelocity - TORQUE_BASE * 0.7); // Reverse is slower
            }
            
            // Player Car Game Over Check (Flipped or Fell)
            const angleInDegrees = car.body.angle * (180 / Math.PI);
            if (Math.abs(angleInDegrees) > 90 || car.body.position.y > canvas.height + 50) {
                gameOver();
            }
            
            // Scoring (based on player car's max distance)
            const carX = car.body.position.x;
            if (carX > score) {
                score = carX;
                scoreDisplay.textContent = Math.floor(score / 10);
            }
            
            // Camera follows the player car
            const targetX = carX - canvas.width * 0.3;
            const currentOffsetX = render.bounds.min.x;
            const newOffsetX = currentOffsetX + (targetX - currentOffsetX) * 0.05;
            Render.lookAt(render, {
                min: { x: newOffsetX, y: 0 },
                max: { x: newOffsetX + canvas.width, y: canvas.height }
            });
            
            // Terrain generation trigger
            if (carX > lastTerrainX - 500) { 
                generateTerrain(10); 
            }
            
        } else {
            // AI CAR CONTROL (Simple automatic forward movement)
            Body.setAngularVelocity(rearWheel, rearWheel.angularVelocity + car.aiSpeed);
            
            // Simple AI Reset (Prevents AI from getting permanently stuck)
            if (car.body.velocity.x < 0.1 && car.body.position.x < lastTerrainX - 100) {
                 // If AI is barely moving, give it a small boost
                 Body.setAngularVelocity(rearWheel, rearWheel.angularVelocity + car.aiSpeed * 2);
            }
        }
    });
});

// Run the game engine and renderer
Engine.run(engine);
Render.run(render);

// Start the game for the first time
initGame();
