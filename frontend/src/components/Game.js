import React, { useEffect, useRef, useState } from 'react';
import GameEngine from '../engine/GameEngine';

function Game({ socket, roomId, gameState, myPlayerId, playerName }) {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const [myPlayer, setMyPlayer] = useState(null);
  const [health, setHealth] = useState(100);
  const [sanity, setSanity] = useState(100);
  const [objectives, setObjectives] = useState(0);

  useEffect(() => {
    if (!canvasRef.current || !gameState) return;

    // Initialize game engine
    const engine = new GameEngine(canvasRef.current, socket, roomId, myPlayerId, gameState);
    engineRef.current = engine;
    engine.start();

    // Find my player
    const player = Object.values(gameState.players).find(p => p.id === myPlayerId);
    setMyPlayer(player);
    if (player) {
      setHealth(player.health);
      setSanity(player.sanity);
    }

    // Listen to game events
    socket.on('player_moved', (data) => {
      if (engine) {
        engine.updatePlayerPosition(data.sid, data.x, data.y);
      }
    });

    socket.on('player_damaged', (data) => {
      if (engine) {
        engine.handlePlayerDamaged(data);
      }
      // Update my health if I'm the target
      const targetPlayer = Object.values(gameState.players).find(p => p.sid === data.target_sid);
      if (targetPlayer && targetPlayer.id === myPlayerId) {
        setHealth(data.health);
      }
    });

    socket.on('player_action_broadcast', (data) => {
      if (engine) {
        engine.handlePlayerAction(data);
      }
    });

    // Update sanity periodically
    const sanityInterval = setInterval(() => {
      if (engine && myPlayer) {
        const currentSanity = engine.getPlayerSanity(myPlayerId);
        setSanity(currentSanity);
      }
    }, 1000);

    return () => {
      if (engine) {
        engine.stop();
      }
      clearInterval(sanityInterval);
    };
  }, [socket, roomId, myPlayerId, gameState]);

  useEffect(() => {
    if (gameState) {
      setObjectives(gameState.objectives_completed || 0);
    }
  }, [gameState]);

  return (
    <div className="game-container" data-testid="game-screen">
      <canvas 
        ref={canvasRef} 
        className="game-canvas"
        data-testid="game-canvas"
      />
      
      <div className="game-hud">
        {/* Role Indicator */}
        {myPlayer && (
          <div className={`role-indicator ${myPlayer.role}`} data-testid="role-indicator">
            {myPlayer.role === 'entity' ? '👻 ENTIDADE' : '🏋️ SOBREVIVENTE'}
          </div>
        )}

        {/* Top HUD - Stats */}
        <div className="hud-top">
          <div className="hud-stat">
            <div className="hud-stat-label">SAÚDE</div>
            <div className="health-bar">
              <div 
                className="health-bar-fill" 
                style={{ width: `${health}%` }}
                data-testid="health-bar"
              />
            </div>
            <div className="hud-stat-value">{Math.round(health)}%</div>
          </div>

          {myPlayer && myPlayer.role === 'survivor' && (
            <div className="hud-stat">
              <div className="hud-stat-label">SANIDADE</div>
              <div className="sanity-bar">
                <div 
                  className="sanity-bar-fill" 
                  style={{ width: `${sanity}%` }}
                  data-testid="sanity-bar"
                />
              </div>
              <div className="hud-stat-value">{Math.round(sanity)}%</div>
            </div>
          )}

          <div className="hud-stat">
            <div className="hud-stat-label">OBJETIVOS</div>
            <div className="hud-stat-value" data-testid="objectives-counter">
              {objectives}/{gameState?.total_objectives || 5}
            </div>
          </div>
        </div>

        {/* Bottom HUD - Game Info */}
        <div className="game-info" data-testid="game-info">
          {myPlayer && myPlayer.role === 'survivor' ? (
            <div>
              <p>🔦 Use WASD para mover | ESPAÇO para interagir</p>
              <p>🎯 Objetivo: Restaure geradores e escape!</p>
            </div>
          ) : (
            <div>
              <p>👻 Use WASD para mover | ESPAÇO para atacar</p>
              <p>🎯 Objetivo: Elimine todos os sobreviventes!</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default Game;
