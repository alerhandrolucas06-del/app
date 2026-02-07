class GameEngine {
  constructor(canvas, socket, roomId, myPlayerId, gameState) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.socket = socket;
    this.roomId = roomId;
    this.myPlayerId = myPlayerId;
    this.gameState = gameState;
    
    // Canvas setup
    this.resizeCanvas();
    window.addEventListener('resize', () => this.resizeCanvas());
    
    // Game world
    this.tileSize = 32;
    this.worldWidth = 100;
    this.worldHeight = 100;
    
    // Camera
    this.camera = { x: 0, y: 0 };
    
    // Players
    this.players = {};
    this.initializePlayers();
    
    // Map objects
    this.walls = [];
    this.generators = [];
    this.items = [];
    this.initializeMap();
    
    // Input
    this.keys = {};
    this.setupInput();
    
    // Game loop
    this.running = false;
    this.lastTime = 0;
    this.deltaTime = 0;
    
    // Sanity system
    this.sanityDecayRate = 0.5; // per second
    this.lastSanityUpdate = Date.now();
    
    // Visual effects
    this.particles = [];
    this.screenShake = 0;
    
    // Audio context for sound effects
    this.sounds = this.initSounds();
  }

  resizeCanvas() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  initializePlayers() {
    if (this.gameState && this.gameState.players) {
      Object.entries(this.gameState.players).forEach(([sid, playerData]) => {
        this.players[sid] = {
          ...playerData,
          x: playerData.x * this.tileSize,
          y: playerData.y * this.tileSize,
          targetX: playerData.x * this.tileSize,
          targetY: playerData.y * this.tileSize,
          spriteFrame: 0,
          animationTime: 0
        };
      });
    }
  }

  initializeMap() {
    // Create mansion layout (walls)
    const mansion = [
      // Outer walls
      { x: 10, y: 10, w: 80, h: 2 },  // Top wall
      { x: 10, y: 88, w: 80, h: 2 },  // Bottom wall
      { x: 10, y: 10, w: 2, h: 80 },  // Left wall
      { x: 88, y: 10, w: 2, h: 80 },  // Right wall
      
      // Inner rooms
      { x: 45, y: 10, w: 2, h: 35 },  // Vertical divider
      { x: 45, y: 55, w: 2, h: 35 },  // Vertical divider
      { x: 10, y: 45, w: 35, h: 2 },  // Horizontal divider
      { x: 55, y: 45, w: 35, h: 2 },  // Horizontal divider
    ];

    mansion.forEach(wall => {
      for (let i = 0; i < wall.w; i++) {
        for (let j = 0; j < wall.h; j++) {
          this.walls.push({
            x: (wall.x + i) * this.tileSize,
            y: (wall.y + j) * this.tileSize,
            width: this.tileSize,
            height: this.tileSize
          });
        }
      }
    });

    // Place generators (objectives)
    this.generators = [
      { x: 20 * this.tileSize, y: 20 * this.tileSize, active: false, progress: 0 },
      { x: 70 * this.tileSize, y: 20 * this.tileSize, active: false, progress: 0 },
      { x: 20 * this.tileSize, y: 70 * this.tileSize, active: false, progress: 0 },
      { x: 70 * this.tileSize, y: 70 * this.tileSize, active: false, progress: 0 },
      { x: 50 * this.tileSize, y: 50 * this.tileSize, active: false, progress: 0 },
    ];

    // Place items
    this.items = [
      { x: 15 * this.tileSize, y: 15 * this.tileSize, type: 'medkit', collected: false },
      { x: 80 * this.tileSize, y: 15 * this.tileSize, type: 'medkit', collected: false },
      { x: 15 * this.tileSize, y: 80 * this.tileSize, type: 'battery', collected: false },
      { x: 80 * this.tileSize, y: 80 * this.tileSize, type: 'battery', collected: false },
    ];
  }

  initSounds() {
    // Initialize Web Audio API context
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    const audioCtx = new AudioContext();
    
    return {
      playTone: (frequency, duration) => {
        const oscillator = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        
        oscillator.frequency.value = frequency;
        oscillator.type = 'sine';
        
        gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);
        
        oscillator.start(audioCtx.currentTime);
        oscillator.stop(audioCtx.currentTime + duration);
      }
    };
  }

  setupInput() {
    window.addEventListener('keydown', (e) => {
      this.keys[e.key.toLowerCase()] = true;
      
      if (e.key === ' ') {
        e.preventDefault();
        this.handleAction();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.key.toLowerCase()] = false;
    });
  }

  handleAction() {
    const myPlayer = this.getMyPlayer();
    if (!myPlayer || !myPlayer.is_alive) return;

    if (myPlayer.role === 'survivor') {
      // Check for nearby generators
      const nearbyGenerator = this.generators.find(gen => {
        const dist = Math.hypot(gen.x - myPlayer.x, gen.y - myPlayer.y);
        return dist < this.tileSize * 2 && !gen.active;
      });

      if (nearbyGenerator) {
        nearbyGenerator.progress += 20;
        if (nearbyGenerator.progress >= 100) {
          nearbyGenerator.active = true;
          this.socket.emit('player_action', {
            room_id: this.roomId,
            action: 'generator_activated'
          });
          this.sounds.playTone(523.25, 0.3); // C5 note
          this.createParticles(nearbyGenerator.x, nearbyGenerator.y, '#00ff00', 20);
        }
      }
    } else if (myPlayer.role === 'entity') {
      // Attack nearby survivors
      Object.values(this.players).forEach(player => {
        if (player.role === 'survivor' && player.is_alive) {
          const dist = Math.hypot(player.x - myPlayer.x, player.y - myPlayer.y);
          if (dist < this.tileSize * 2) {
            this.socket.emit('damage_player', {
              room_id: this.roomId,
              target_sid: player.sid,
              damage: 25
            });
            this.sounds.playTone(220, 0.2); // A3 note
            this.screenShake = 10;
            this.createParticles(player.x, player.y, '#ff0000', 15);
          }
        }
      });
    }
  }

  start() {
    this.running = true;
    this.lastTime = performance.now();
    this.gameLoop();
  }

  stop() {
    this.running = false;
  }

  gameLoop = (currentTime) => {
    if (!this.running) return;

    this.deltaTime = (currentTime - this.lastTime) / 1000;
    this.lastTime = currentTime;

    this.update();
    this.render();

    requestAnimationFrame(this.gameLoop);
  }

  update() {
    const myPlayer = this.getMyPlayer();
    if (!myPlayer || !myPlayer.is_alive) return;

    // Handle input
    let dx = 0;
    let dy = 0;

    if (this.keys['w']) dy -= 1;
    if (this.keys['s']) dy += 1;
    if (this.keys['a']) dx -= 1;
    if (this.keys['d']) dx += 1;

    // Normalize diagonal movement
    if (dx !== 0 && dy !== 0) {
      dx *= 0.707;
      dy *= 0.707;
    }

    // Move player
    if (dx !== 0 || dy !== 0) {
      const speed = myPlayer.speed * this.tileSize * this.deltaTime;
      const newX = myPlayer.x + dx * speed;
      const newY = myPlayer.y + dy * speed;

      // Collision detection
      if (!this.checkCollision(newX, newY, 16)) {
        myPlayer.x = newX;
        myPlayer.y = newY;

        // Emit position update (throttled)
        if (!this.lastPositionUpdate || Date.now() - this.lastPositionUpdate > 50) {
          this.socket.emit('player_move', {
            room_id: this.roomId,
            x: myPlayer.x / this.tileSize,
            y: myPlayer.y / this.tileSize
          });
          this.lastPositionUpdate = Date.now();
        }
      }

      // Animation
      myPlayer.animationTime += this.deltaTime;
      if (myPlayer.animationTime > 0.2) {
        myPlayer.spriteFrame = (myPlayer.spriteFrame + 1) % 4;
        myPlayer.animationTime = 0;
      }
    }

    // Update camera
    this.camera.x = myPlayer.x - this.canvas.width / 2;
    this.camera.y = myPlayer.y - this.canvas.height / 2;

    // Update sanity for survivors
    if (myPlayer.role === 'survivor') {
      const now = Date.now();
      const timeSinceLastUpdate = (now - this.lastSanityUpdate) / 1000;
      
      if (timeSinceLastUpdate >= 1) {
        // Check if near entity
        const entityPlayer = Object.values(this.players).find(p => p.role === 'entity');
        if (entityPlayer) {
          const distToEntity = Math.hypot(entityPlayer.x - myPlayer.x, entityPlayer.y - myPlayer.y);
          if (distToEntity < this.tileSize * 10) {
            myPlayer.sanity -= this.sanityDecayRate * 2;
          } else {
            myPlayer.sanity = Math.min(100, myPlayer.sanity + 0.2);
          }
        }

        myPlayer.sanity = Math.max(0, Math.min(100, myPlayer.sanity));
        
        this.socket.emit('update_sanity', {
          room_id: this.roomId,
          sanity: myPlayer.sanity
        });
        
        this.lastSanityUpdate = now;
      }
    }

    // Update particles
    this.particles = this.particles.filter(p => {
      p.life -= this.deltaTime;
      p.x += p.vx * this.deltaTime;
      p.y += p.vy * this.deltaTime;
      p.vy += 100 * this.deltaTime; // Gravity
      return p.life > 0;
    });

    // Update screen shake
    if (this.screenShake > 0) {
      this.screenShake -= this.deltaTime * 50;
    }
  }

  checkCollision(x, y, radius) {
    for (const wall of this.walls) {
      if (x + radius > wall.x && x - radius < wall.x + wall.width &&
          y + radius > wall.y && y - radius < wall.y + wall.height) {
        return true;
      }
    }
    return false;
  }

  render() {
    // Clear canvas
    this.ctx.fillStyle = '#0a0a0a';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Apply screen shake
    this.ctx.save();
    if (this.screenShake > 0) {
      this.ctx.translate(
        (Math.random() - 0.5) * this.screenShake,
        (Math.random() - 0.5) * this.screenShake
      );
    }

    // Apply camera transform
    this.ctx.save();
    this.ctx.translate(-this.camera.x, -this.camera.y);

    // Render floor
    this.renderFloor();

    // Render walls
    this.renderWalls();

    // Render generators
    this.renderGenerators();

    // Render items
    this.renderItems();

    // Render particles
    this.renderParticles();

    // Render players
    this.renderPlayers();

    this.ctx.restore();

    // Render sanity effects
    this.renderSanityEffects();

    this.ctx.restore();
  }

  renderFloor() {
    const startX = Math.floor(this.camera.x / this.tileSize);
    const startY = Math.floor(this.camera.y / this.tileSize);
    const endX = Math.ceil((this.camera.x + this.canvas.width) / this.tileSize);
    const endY = Math.ceil((this.camera.y + this.canvas.height) / this.tileSize);

    for (let x = startX; x <= endX; x++) {
      for (let y = startY; y <= endY; y++) {
        const px = x * this.tileSize;
        const py = y * this.tileSize;
        
        // Checkerboard pattern
        const shade = (x + y) % 2 === 0 ? '#1a1a1a' : '#151515';
        this.ctx.fillStyle = shade;
        this.ctx.fillRect(px, py, this.tileSize, this.tileSize);
      }
    }
  }

  renderWalls() {
    this.ctx.fillStyle = '#2a0a0a';
    this.ctx.strokeStyle = '#8B0000';
    this.ctx.lineWidth = 2;

    this.walls.forEach(wall => {
      this.ctx.fillRect(wall.x, wall.y, wall.width, wall.height);
      this.ctx.strokeRect(wall.x, wall.y, wall.width, wall.height);
    });
  }

  renderGenerators() {
    this.generators.forEach(gen => {
      const size = this.tileSize * 1.5;
      const x = gen.x - size / 2;
      const y = gen.y - size / 2;

      // Generator body
      this.ctx.fillStyle = gen.active ? '#00ff00' : '#444444';
      this.ctx.fillRect(x, y, size, size);
      
      this.ctx.strokeStyle = gen.active ? '#00aa00' : '#666666';
      this.ctx.lineWidth = 3;
      this.ctx.strokeRect(x, y, size, size);

      // Progress bar
      if (!gen.active && gen.progress > 0) {
        const barHeight = 8;
        const barY = y - 15;
        this.ctx.fillStyle = '#333';
        this.ctx.fillRect(x, barY, size, barHeight);
        this.ctx.fillStyle = '#00ff00';
        this.ctx.fillRect(x, barY, size * (gen.progress / 100), barHeight);
      }

      // Pulsing effect
      if (gen.active) {
        this.ctx.save();
        this.ctx.globalAlpha = 0.3 + Math.sin(Date.now() / 200) * 0.2;
        this.ctx.fillStyle = '#00ff00';
        this.ctx.fillRect(x - 5, y - 5, size + 10, size + 10);
        this.ctx.restore();
      }
    });
  }

  renderItems() {
    this.items.forEach(item => {
      if (item.collected) return;

      const size = this.tileSize;
      const x = item.x - size / 2;
      const y = item.y - size / 2;

      // Item glow
      this.ctx.save();
      this.ctx.globalAlpha = 0.5;
      const gradient = this.ctx.createRadialGradient(item.x, item.y, 0, item.x, item.y, size);
      gradient.addColorStop(0, item.type === 'medkit' ? '#ff00ff' : '#ffff00');
      gradient.addColorStop(1, 'transparent');
      this.ctx.fillStyle = gradient;
      this.ctx.fillRect(x - size / 2, y - size / 2, size * 2, size * 2);
      this.ctx.restore();

      // Item body
      this.ctx.fillStyle = item.type === 'medkit' ? '#ff00ff' : '#ffff00';
      this.ctx.fillRect(x, y, size, size);
      
      // Item icon (simple)
      this.ctx.fillStyle = '#000';
      this.ctx.font = `${size * 0.6}px Arial`;
      this.ctx.textAlign = 'center';
      this.ctx.textBaseline = 'middle';
      this.ctx.fillText(item.type === 'medkit' ? '+' : '⚡', item.x, item.y);
    });
  }

  renderPlayers() {
    Object.values(this.players).forEach(player => {
      if (!player.is_alive) return;

      const size = this.tileSize;
      const x = player.x - size / 2;
      const y = player.y - size / 2;

      // Shadow
      this.ctx.save();
      this.ctx.globalAlpha = 0.3;
      this.ctx.fillStyle = '#000';
      this.ctx.beginPath();
      this.ctx.ellipse(player.x, player.y + size / 2, size / 2, size / 4, 0, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.restore();

      // Player body
      if (player.role === 'entity') {
        // Entity appearance
        this.ctx.fillStyle = '#8B0000';
        this.ctx.beginPath();
        this.ctx.moveTo(player.x, y);
        this.ctx.lineTo(x + size, y + size / 2);
        this.ctx.lineTo(player.x, y + size);
        this.ctx.lineTo(x, y + size / 2);
        this.ctx.closePath();
        this.ctx.fill();

        // Glowing eyes
        this.ctx.fillStyle = '#ff0000';
        this.ctx.beginPath();
        this.ctx.arc(player.x - 8, y + size / 3, 4, 0, Math.PI * 2);
        this.ctx.arc(player.x + 8, y + size / 3, 4, 0, Math.PI * 2);
        this.ctx.fill();

        // Red aura
        this.ctx.save();
        this.ctx.globalAlpha = 0.3;
        const gradient = this.ctx.createRadialGradient(player.x, player.y, 0, player.x, player.y, size * 2);
        gradient.addColorStop(0, '#ff0000');
        gradient.addColorStop(1, 'transparent');
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(x - size, y - size, size * 3, size * 3);
        this.ctx.restore();
      } else {
        // Survivor appearance
        this.ctx.fillStyle = '#4169e1';
        this.ctx.fillRect(x, y, size, size);
        
        this.ctx.strokeStyle = '#6495ed';
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(x, y, size, size);

        // Lantern light
        if (player.has_lantern) {
          this.ctx.save();
          this.ctx.globalAlpha = 0.2;
          const gradient = this.ctx.createRadialGradient(player.x, player.y, 0, player.x, player.y, this.tileSize * 5);
          gradient.addColorStop(0, '#ffff88');
          gradient.addColorStop(1, 'transparent');
          this.ctx.fillStyle = gradient;
          this.ctx.fillRect(x - this.tileSize * 4, y - this.tileSize * 4, this.tileSize * 9, this.tileSize * 9);
          this.ctx.restore();
        }
      }

      // Player name
      this.ctx.fillStyle = '#fff';
      this.ctx.font = '12px Arial';
      this.ctx.textAlign = 'center';
      this.ctx.textBaseline = 'top';
      this.ctx.fillText(player.name, player.x, y - 20);

      // Health bar
      const barWidth = size;
      const barHeight = 6;
      const barY = y - 10;
      this.ctx.fillStyle = '#333';
      this.ctx.fillRect(x, barY, barWidth, barHeight);
      this.ctx.fillStyle = player.role === 'entity' ? '#8B0000' : '#00ff00';
      this.ctx.fillRect(x, barY, barWidth * (player.health / (player.role === 'entity' ? 200 : 100)), barHeight);
    });
  }

  renderParticles() {
    this.particles.forEach(p => {
      this.ctx.save();
      this.ctx.globalAlpha = p.life;
      this.ctx.fillStyle = p.color;
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.restore();
    });
  }

  renderSanityEffects() {
    const myPlayer = this.getMyPlayer();
    if (!myPlayer || myPlayer.role !== 'survivor') return;

    const sanity = myPlayer.sanity;
    
    // Vignette effect
    if (sanity < 50) {
      const gradient = this.ctx.createRadialGradient(
        this.canvas.width / 2, this.canvas.height / 2, this.canvas.width / 4,
        this.canvas.width / 2, this.canvas.height / 2, this.canvas.width / 2
      );
      gradient.addColorStop(0, 'transparent');
      gradient.addColorStop(1, `rgba(139, 0, 0, ${(50 - sanity) / 100})`);
      this.ctx.fillStyle = gradient;
      this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }

    // Screen distortion
    if (sanity < 30) {
      this.ctx.save();
      this.ctx.globalAlpha = (30 - sanity) / 50;
      this.ctx.fillStyle = '#ff0000';
      for (let i = 0; i < 5; i++) {
        const x = Math.random() * this.canvas.width;
        const y = Math.random() * this.canvas.height;
        const w = Math.random() * 100 + 50;
        const h = Math.random() * 5 + 2;
        this.ctx.fillRect(x, y, w, h);
      }
      this.ctx.restore();
    }
  }

  createParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 200,
        vy: (Math.random() - 0.5) * 200 - 100,
        color,
        size: Math.random() * 4 + 2,
        life: 1
      });
    }
  }

  updatePlayerPosition(sid, x, y) {
    if (this.players[sid]) {
      this.players[sid].x = x * this.tileSize;
      this.players[sid].y = y * this.tileSize;
    }
  }

  handlePlayerDamaged(data) {
    if (data.target_sid && this.players[data.target_sid]) {
      this.players[data.target_sid].health = data.health;
      this.players[data.target_sid].is_alive = data.is_alive;
      
      // Create blood particles
      const player = this.players[data.target_sid];
      this.createParticles(player.x, player.y, '#ff0000', 20);
      this.screenShake = 15;
    }
  }

  handlePlayerAction(data) {
    // Handle various player actions
    if (data.action === 'generator_activated') {
      // Visual feedback for generator activation
      this.sounds.playTone(659.25, 0.3); // E5 note
    }
  }

  getMyPlayer() {
    return Object.values(this.players).find(p => p.id === this.myPlayerId);
  }

  getPlayerSanity(playerId) {
    const player = Object.values(this.players).find(p => p.id === playerId);
    return player ? player.sanity : 100;
  }
}

export default GameEngine;
