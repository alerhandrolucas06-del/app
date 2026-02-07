import React, { useState, useEffect } from 'react';

function MainMenu({ onCreateRoom, onJoinRoom, socket }) {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showBrowseModal, setShowBrowseModal] = useState(false);
  const [playerName, setPlayerName] = useState('');
  const [duration, setDuration] = useState('medium');
  const [roomCode, setRoomCode] = useState('');
  const [availableRooms, setAvailableRooms] = useState([]);

  useEffect(() => {
    if (socket) {
      socket.on('rooms_list', (data) => {
        setAvailableRooms(data.rooms);
      });
    }
  }, [socket]);

  const handleCreateRoom = () => {
    if (playerName.trim()) {
      onCreateRoom(playerName, duration);
      setShowCreateModal(false);
    }
  };

  const handleJoinRoom = () => {
    if (playerName.trim() && roomCode.trim()) {
      onJoinRoom(playerName, roomCode.toUpperCase());
      setShowJoinModal(false);
    }
  };

  const handleBrowseRooms = () => {
    setShowBrowseModal(true);
    if (socket) {
      socket.emit('get_rooms', {});
    }
  };

  const handleJoinFromBrowse = (room) => {
    setShowBrowseModal(false);
    setRoomCode(room.room_id);
    setShowJoinModal(true);
  };

  const refreshRooms = () => {
    if (socket) {
      socket.emit('get_rooms', {});
    }
  };

  return (
    <div className="main-menu">
      <h1 className="menu-title" data-testid="game-title">DARK ECHOES</h1>
      <p className="menu-subtitle">Terror Multiplayer Assimétrico</p>
      
      <div className="menu-options">
        <button 
          className="menu-button" 
          onClick={() => setShowCreateModal(true)}
          data-testid="create-room-btn"
        >
          🎮 CRIAR SALA
        </button>
        <button 
          className="menu-button" 
          onClick={() => setShowJoinModal(true)}
          data-testid="join-room-btn"
        >
          🚪 ENTRAR COM CÓDIGO
        </button>
        <button 
          className="menu-button" 
          onClick={handleBrowseRooms}
          data-testid="browse-rooms-btn"
        >
          🔍 PROCURAR SALAS
        </button>
        <button 
          className="menu-button" 
          style={{ marginTop: '2rem', fontSize: '0.9rem' }}
        >
          ❓ COMO JOGAR
        </button>
      </div>

      {/* Create Room Modal */}
      {showCreateModal && (
        <div className="modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h2>Criar Nova Sala</h2>
            <input
              type="text"
              placeholder="Seu nome"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              maxLength={20}
              data-testid="player-name-input"
            />
            <select 
              value={duration} 
              onChange={(e) => setDuration(e.target.value)}
              data-testid="duration-select"
            >
              <option value="short">Rápida (5-15 min)</option>
              <option value="medium">Média (15-30 min)</option>
              <option value="long">Longa (30+ min)</option>
            </select>
            <div className="modal-buttons">
              <button onClick={handleCreateRoom} data-testid="confirm-create-btn">
                Criar
              </button>
              <button onClick={() => setShowCreateModal(false)}>
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Join Room Modal */}
      {showJoinModal && (
        <div className="modal-overlay" onClick={() => setShowJoinModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h2>Entrar na Sala</h2>
            <input
              type="text"
              placeholder="Seu nome"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              maxLength={20}
              data-testid="join-player-name-input"
            />
            <input
              type="text"
              placeholder="Código da sala"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              maxLength={8}
              data-testid="room-code-input"
            />
            <div className="modal-buttons">
              <button onClick={handleJoinRoom} data-testid="confirm-join-btn">
                Entrar
              </button>
              <button onClick={() => setShowJoinModal(false)}>
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Browse Rooms Modal */}
      {showBrowseModal && (
        <div className="modal-overlay" onClick={() => setShowBrowseModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ minWidth: '500px' }}>
            <h2>Salas Disponíveis</h2>
            <div className="rooms-list">
              {availableRooms.length === 0 ? (
                <p style={{ textAlign: 'center', color: '#888', padding: '2rem' }}>
                  Nenhuma sala disponível no momento.
                </p>
              ) : (
                availableRooms.map((room) => (
                  <div 
                    key={room.room_id} 
                    className="room-item"
                    onClick={() => handleJoinFromBrowse(room)}
                    data-testid={`room-${room.room_id}`}
                  >
                    <div className="room-info">
                      <div className="room-code-text">{room.room_id}</div>
                      <div className="room-players">
                        👥 {room.players}/{room.max_players} jogadores | 
                        ⏱️ {room.duration === 'short' ? 'Rápida' : room.duration === 'medium' ? 'Média' : 'Longa'}
                      </div>
                    </div>
                    <div>→</div>
                  </div>
                ))
              )}
            </div>
            <div className="modal-buttons">
              <button onClick={refreshRooms}>🔄 Atualizar</button>
              <button onClick={() => setShowBrowseModal(false)}>Fechar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default MainMenu;
