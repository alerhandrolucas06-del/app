import uuid
import asyncio
from datetime import datetime, timezone
from typing import Dict, List, Optional
import random

class Player:
    def __init__(self, sid: str, name: str):
        self.sid = sid
        self.id = str(uuid.uuid4())
        self.name = name
        self.role = None  # 'survivor' or 'entity'
        self.x = 0
        self.y = 0
        self.health = 100
        self.sanity = 100
        self.is_alive = True
        self.has_lantern = False
        self.inventory = []
        self.speed = 2

    def to_dict(self):
        return {
            'id': self.id,
            'sid': self.sid,
            'name': self.name,
            'role': self.role,
            'x': self.x,
            'y': self.y,
            'health': self.health,
            'sanity': self.sanity,
            'is_alive': self.is_alive,
            'has_lantern': self.has_lantern,
            'inventory': self.inventory,
            'speed': self.speed
        }

class GameRoom:
    def __init__(self, room_id: str, host_sid: str, host_name: str, duration: str = 'medium'):
        self.room_id = room_id
        self.host_sid = host_sid
        self.players: Dict[str, Player] = {}
        self.max_players = 5
        self.game_started = False
        self.game_ended = False
        self.created_at = datetime.now(timezone.utc)
        self.duration = duration  # 'short', 'medium', 'long'
        self.objectives_completed = 0
        self.total_objectives = 5
        self.entity_player_id = None
        self.map_name = 'victorian_mansion'
        self.game_time = 0
        self.survivors_escaped = 0
        
        # Add host as first player
        self.add_player(host_sid, host_name)

    def add_player(self, sid: str, name: str) -> Optional[Player]:
        if len(self.players) >= self.max_players:
            return None
        player = Player(sid, name)
        self.players[sid] = player
        return player

    def remove_player(self, sid: str):
        if sid in self.players:
            del self.players[sid]
            if sid == self.host_sid and len(self.players) > 0:
                # Transfer host to another player
                self.host_sid = list(self.players.keys())[0]

    def start_game(self):
        if len(self.players) < 2:
            return False
        
        self.game_started = True
        
        # Randomly assign one player as entity
        player_sids = list(self.players.keys())
        entity_sid = random.choice(player_sids)
        
        for sid, player in self.players.items():
            if sid == entity_sid:
                player.role = 'entity'
                self.entity_player_id = player.id
                player.health = 200
                player.speed = 2.5
                player.x = 50  # Center of map
                player.y = 50
            else:
                player.role = 'survivor'
                player.has_lantern = True
                # Spawn survivors at corners
                spawn_points = [(10, 10), (90, 10), (10, 90), (90, 90)]
                spawn = random.choice(spawn_points)
                player.x = spawn[0]
                player.y = spawn[1]
        
        return True

    def get_game_state(self):
        return {
            'room_id': self.room_id,
            'host_sid': self.host_sid,
            'players': {sid: player.to_dict() for sid, player in self.players.items()},
            'game_started': self.game_started,
            'game_ended': self.game_ended,
            'duration': self.duration,
            'objectives_completed': self.objectives_completed,
            'total_objectives': self.total_objectives,
            'entity_player_id': self.entity_player_id,
            'map_name': self.map_name,
            'game_time': self.game_time,
            'survivors_escaped': self.survivors_escaped
        }

    def update_player_position(self, sid: str, x: float, y: float):
        if sid in self.players:
            self.players[sid].x = x
            self.players[sid].y = y

    def update_player_sanity(self, sid: str, sanity: float):
        if sid in self.players:
            self.players[sid].sanity = max(0, min(100, sanity))

    def damage_player(self, sid: str, damage: int):
        if sid in self.players:
            player = self.players[sid]
            player.health -= damage
            if player.health <= 0:
                player.is_alive = False
                player.health = 0

class GameManager:
    def __init__(self):
        self.rooms: Dict[str, GameRoom] = {}

    def create_room(self, host_sid: str, host_name: str, duration: str = 'medium') -> GameRoom:
        room_id = str(uuid.uuid4())[:8]
        room = GameRoom(room_id, host_sid, host_name, duration)
        self.rooms[room_id] = room
        return room

    def get_room(self, room_id: str) -> Optional[GameRoom]:
        return self.rooms.get(room_id)

    def join_room(self, room_id: str, sid: str, name: str) -> Optional[Player]:
        room = self.get_room(room_id)
        if room and not room.game_started:
            return room.add_player(sid, name)
        return None

    def leave_room(self, room_id: str, sid: str):
        room = self.get_room(room_id)
        if room:
            room.remove_player(sid)
            if len(room.players) == 0:
                del self.rooms[room_id]

    def get_available_rooms(self) -> List[Dict]:
        return [
            {
                'room_id': room.room_id,
                'players': len(room.players),
                'max_players': room.max_players,
                'game_started': room.game_started,
                'duration': room.duration
            }
            for room in self.rooms.values()
            if not room.game_started and len(room.players) < room.max_players
        ]
