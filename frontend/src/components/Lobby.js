import React, { useEffect, useState } from 'react';

function Lobby({ socket, roomId, gameState, myPlayerId, onStartGame, onBackToMenu }) {
  const [players, setPlayers] = useState([]);
  const [isHost, setIsHost] = useState(false);

  useEffect(() => {
    if (gameState && gameState.players) {
      const playersList = Object.values(gameState.players);
      setPlayers(playersList);
      
      // Check if current player is host
      const myPlayer = playersList.find(p => p.id === myPlayerId);
      if (myPlayer) {
        setIsHost(myPlayer.sid === gameState.host_sid);
      }
    }
  }, [gameState, myPlayerId]);

  const canStartGame = players.length >= 2 && players.length <= 5;

  return (
    <div className="lobby" data-testid="lobby-screen">
      <div className="lobby-header">
        <h1>SALA DE ESPERA</h1>
        <div className="room-code" data-testid="room-code-display">
          Código: <strong>{roomId}</strong>
        </div>
        <p style={{ color: '#888', marginTop: '1rem' }}>
          Compartilhe este código com seus amigos!
        </p>
      </div>

      <div className="players-list">
        <h2>Jogadores ({players.length}/5)</h2>
        {players.map((player) => (
          <div 
            key={player.id} 
            className={`player-item ${player.id === myPlayerId ? 'you' : ''}`}
            data-testid={`player-${player.id}`}
          >
            <div className="player-name">
              {player.name}
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              {player.sid === gameState?.host_sid && (
                <span className="player-badge host">HOST</span>
              )}
              {player.id === myPlayerId && (
                <span className="player-badge you">VOCÊ</span>
              )}
            </div>
          </div>
        ))}
        
        {players.length < 5 && (
          <div style={{ textAlign: 'center', marginTop: '2rem', color: '#888' }}>
            Aguardando mais {5 - players.length} jogador(es)...
          </div>
        )}
      </div>

      <div className="lobby-actions">
        {isHost && (
          <button 
            className="menu-button"
            onClick={onStartGame}
            disabled={!canStartGame}
            style={{ 
              opacity: canStartGame ? 1 : 0.5,
              cursor: canStartGame ? 'pointer' : 'not-allowed'
            }}
            data-testid="start-game-btn"
          >
            🎮 INICIAR JOGO
          </button>
        )}
        {!isHost && (
          <div style={{ textAlign: 'center', color: '#888' }}>
            Aguardando o host iniciar o jogo...
          </div>
        )}
        <button 
          className="menu-button"
          onClick={onBackToMenu}
          style={{ background: '#333', borderColor: '#666' }}
          data-testid="back-to-menu-btn"
        >
          ← VOLTAR AO MENU
        </button>
      </div>

      {!canStartGame && isHost && (
        <div style={{ textAlign: 'center', color: '#ff6666', marginTop: '1rem' }}>
          ⚠️ Mínimo de 2 jogadores necessário para iniciar
        </div>
      )}
    </div>
  );
}

export default Lobby;
