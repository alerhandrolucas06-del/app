from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import socketio
from dotenv import load_dotenv
from pathlib import Path
import os
import logging
from game_state import GameManager

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Create Socket.IO server
sio = socketio.AsyncServer(
    async_mode='asgi',
    cors_allowed_origins='*',
    logger=True,
    engineio_logger=True
)

# Create FastAPI app
app = FastAPI()

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize game manager
game_manager = GameManager()

# Socket.IO event handlers
@sio.event
async def connect(sid, environ):
    logger.info(f"Client connected: {sid}")
    await sio.emit('connected', {'sid': sid}, room=sid)

@sio.event
async def disconnect(sid):
    logger.info(f"Client disconnected: {sid}")
    # Remove player from any room they're in
    for room in list(game_manager.rooms.values()):
        if sid in room.players:
            room_id = room.room_id
            game_manager.leave_room(room_id, sid)
            # Notify other players
            await sio.emit('player_left', {'sid': sid}, room=room_id)
            await sio.emit('game_state', room.get_game_state(), room=room_id)

@sio.event
async def create_room(sid, data):
    try:
        player_name = data.get('name', 'Player')
        duration = data.get('duration', 'medium')
        room = game_manager.create_room(sid, player_name, duration)
        
        # Join the socket.io room
        await sio.enter_room(sid, room.room_id)
        
        logger.info(f"Room created: {room.room_id} by {player_name}")
        await sio.emit('room_created', {
            'room_id': room.room_id,
            'player': room.players[sid].to_dict()
        }, room=sid)
        await sio.emit('game_state', room.get_game_state(), room=room.room_id)
    except Exception as e:
        logger.error(f"Error creating room: {e}")
        await sio.emit('error', {'message': str(e)}, room=sid)

@sio.event
async def join_room(sid, data):
    try:
        room_id = data.get('room_id')
        player_name = data.get('name', 'Player')
        
        player = game_manager.join_room(room_id, sid, player_name)
        if player:
            await sio.enter_room(sid, room_id)
            room = game_manager.get_room(room_id)
            
            logger.info(f"Player {player_name} joined room {room_id}")
            await sio.emit('room_joined', {
                'room_id': room_id,
                'player': player.to_dict()
            }, room=sid)
            
            # Notify all players in room
            await sio.emit('player_joined', {
                'player': player.to_dict()
            }, room=room_id, skip_sid=sid)
            
            await sio.emit('game_state', room.get_game_state(), room=room_id)
        else:
            await sio.emit('error', {'message': 'Não foi possível entrar na sala'}, room=sid)
    except Exception as e:
        logger.error(f"Error joining room: {e}")
        await sio.emit('error', {'message': str(e)}, room=sid)

@sio.event
async def get_rooms(sid, data):
    try:
        rooms = game_manager.get_available_rooms()
        await sio.emit('rooms_list', {'rooms': rooms}, room=sid)
    except Exception as e:
        logger.error(f"Error getting rooms: {e}")
        await sio.emit('error', {'message': str(e)}, room=sid)

@sio.event
async def start_game(sid, data):
    try:
        room_id = data.get('room_id')
        room = game_manager.get_room(room_id)
        
        if room and room.host_sid == sid:
            if room.start_game():
                logger.info(f"Game started in room {room_id}")
                await sio.emit('game_started', room.get_game_state(), room=room_id)
            else:
                await sio.emit('error', {'message': 'Mínimo de 2 jogadores necessário'}, room=sid)
        else:
            await sio.emit('error', {'message': 'Apenas o host pode iniciar o jogo'}, room=sid)
    except Exception as e:
        logger.error(f"Error starting game: {e}")
        await sio.emit('error', {'message': str(e)}, room=sid)

@sio.event
async def player_move(sid, data):
    try:
        room_id = data.get('room_id')
        x = data.get('x')
        y = data.get('y')
        
        room = game_manager.get_room(room_id)
        if room and room.game_started:
            room.update_player_position(sid, x, y)
            # Broadcast position to other players
            await sio.emit('player_moved', {
                'sid': sid,
                'x': x,
                'y': y
            }, room=room_id, skip_sid=sid)
    except Exception as e:
        logger.error(f"Error moving player: {e}")

@sio.event
async def player_action(sid, data):
    try:
        room_id = data.get('room_id')
        action_type = data.get('action')
        target = data.get('target')
        
        room = game_manager.get_room(room_id)
        if room and room.game_started:
            # Broadcast action to all players
            await sio.emit('player_action_broadcast', {
                'sid': sid,
                'action': action_type,
                'target': target
            }, room=room_id)
    except Exception as e:
        logger.error(f"Error processing action: {e}")

@sio.event
async def update_sanity(sid, data):
    try:
        room_id = data.get('room_id')
        sanity = data.get('sanity')
        
        room = game_manager.get_room(room_id)
        if room:
            room.update_player_sanity(sid, sanity)
    except Exception as e:
        logger.error(f"Error updating sanity: {e}")

@sio.event
async def damage_player(sid, data):
    try:
        room_id = data.get('room_id')
        target_sid = data.get('target_sid')
        damage = data.get('damage', 25)
        
        room = game_manager.get_room(room_id)
        if room and room.game_started:
            room.damage_player(target_sid, damage)
            
            # Notify all players
            await sio.emit('player_damaged', {
                'target_sid': target_sid,
                'damage': damage,
                'health': room.players[target_sid].health,
                'is_alive': room.players[target_sid].is_alive
            }, room=room_id)
    except Exception as e:
        logger.error(f"Error damaging player: {e}")

# Mount Socket.IO app
socket_app = socketio.ASGIApp(sio, app)

# Health check endpoint
@app.get("/api/health")
async def health_check():
    return {"status": "ok", "game": "DARK ECHOES"}
