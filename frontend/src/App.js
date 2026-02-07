import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import MainMenu from './components/MainMenu';
import Lobby from './components/Lobby';
import Game from './components/Game';
import './App.css';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8001';

function App() {
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [currentScreen, setCurrentScreen] = useState('menu'); // 'menu', 'lobby', 'game'
  const [playerName, setPlayerName] = useState('');
  const [roomId, setRoomId] = useState(null);
  const [gameState, setGameState] = useState(null);
  const [myPlayerId, setMyPlayerId] = useState(null);

  useEffect(() => {
    // Initialize socket connection
    const newSocket = io(BACKEND_URL, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    newSocket.on('connect', () => {
      console.log('✅ Conectado ao servidor!');
      setConnected(true);
    });

    newSocket.on('disconnect', () => {
      console.log('❌ Desconectado do servidor');
      setConnected(false);
    });

    newSocket.on('connected', (data) => {
      console.log('Socket ID:', data.sid);
    });

    newSocket.on('room_created', (data) => {
      console.log('Sala criada:', data);
      setRoomId(data.room_id);
      setMyPlayerId(data.player.id);
      setCurrentScreen('lobby');
    });

    newSocket.on('room_joined', (data) => {
      console.log('Entrou na sala:', data);
      setRoomId(data.room_id);
      setMyPlayerId(data.player.id);
      setCurrentScreen('lobby');
    });

    newSocket.on('game_state', (state) => {
      console.log('Estado do jogo atualizado:', state);
      setGameState(state);
    });

    newSocket.on('game_started', (state) => {
      console.log('🎮 Jogo iniciado!', state);
      setGameState(state);
      setCurrentScreen('game');
    });

    newSocket.on('error', (data) => {
      console.error('Erro:', data.message);
      alert(data.message);
    });

    setSocket(newSocket);

    return () => {
      newSocket.close();
    };
  }, []);

  const createRoom = (name, duration) => {
    if (socket && connected) {
      setPlayerName(name);
      socket.emit('create_room', { name, duration });
    }
  };

  const joinRoom = (name, roomId) => {
    if (socket && connected) {
      setPlayerName(name);
      socket.emit('join_room', { name, room_id: roomId });
    }
  };

  const startGame = () => {
    if (socket && connected && roomId) {
      socket.emit('start_game', { room_id: roomId });
    }
  };

  const backToMenu = () => {
    setCurrentScreen('menu');
    setRoomId(null);
    setGameState(null);
  };

  return (
    <div className="App">
      {!connected && (
        <div className="connection-status">
          <div className="loading-spinner"></div>
          <p>Conectando ao servidor...</p>
        </div>
      )}

      {connected && currentScreen === 'menu' && (
        <MainMenu 
          onCreateRoom={createRoom}
          onJoinRoom={joinRoom}
          socket={socket}
        />
      )}

      {connected && currentScreen === 'lobby' && (
        <Lobby
          socket={socket}
          roomId={roomId}
          gameState={gameState}
          myPlayerId={myPlayerId}
          onStartGame={startGame}
          onBackToMenu={backToMenu}
        />
      )}

      {connected && currentScreen === 'game' && (
        <Game
          socket={socket}
          roomId={roomId}
          gameState={gameState}
          myPlayerId={myPlayerId}
          playerName={playerName}
        />
      )}
    </div>
  );
}

export default App;
