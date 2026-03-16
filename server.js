const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// Ruta de prueba para ver si el servidor funciona
app.get('/', (req, res) => {
  res.json({ 
    status: 'ok', 
    message: 'Servidor de señalización funcionando',
    timestamp: new Date().toISOString()
  });
});

// Crear servidor HTTP
const server = http.createServer(app);

// Configurar WebSocket
const wss = new WebSocket.Server({ 
  server,
  path: '/ws'  // La conexión WebSocket será en wss://tusitio.com/ws
});

// Almacenar usuarios conectados
const connectedUsers = new Map();

// Manejar conexiones WebSocket
wss.on('connection', (ws, req) => {
  const clientId = generateClientId();
  console.log(`🔌 Cliente conectado: ${clientId}`);

  // Enviar ID al cliente
  ws.send(JSON.stringify({
    type: 'connected',
    clientId: clientId,
    message: 'Conectado al servidor de señalización'
  }));

  // Manejar mensajes recibidos
  ws.on('message', (data) => {
    try {
      const message = JSON.parse(data);
      console.log(`📨 Mensaje recibido de ${clientId}:`, message.type);

      // Procesar según el tipo de mensaje
      switch(message.type) {
        case 'join-call':
          // Usuario se une a una llamada
          connectedUsers.set(clientId, {
            ws: ws,
            callId: message.callId,
            userId: message.userId
          });
          
          // Notificar a otros en la misma sala
          broadcastToCall(message.callId, {
            type: 'user-joined',
            userId: message.userId,
            clientId: clientId
          }, clientId);
          break;

        case 'offer':
          // Reenviar oferta WebRTC
          broadcastToCall(message.callId, {
            type: 'offer',
            offer: message.offer,
            fromUserId: message.userId,
            fromClientId: clientId
          }, clientId);
          break;

        case 'answer':
          // Reenviar respuesta
          broadcastToCall(message.callId, {
            type: 'answer',
            answer: message.answer,
            fromUserId: message.userId,
            fromClientId: clientId
          }, clientId);
          break;

        case 'ice-candidate':
          // Reenviar candidatos ICE
          broadcastToCall(message.callId, {
            type: 'ice-candidate',
            candidate: message.candidate,
            fromUserId: message.userId,
            fromClientId: clientId
          }, clientId);
          break;

        case 'hangup':
          // Usuario cuelga
          broadcastToCall(message.callId, {
            type: 'user-hungup',
            userId: message.userId,
            clientId: clientId
          }, clientId);
          connectedUsers.delete(clientId);
          break;

        default:
          console.log('Tipo de mensaje desconocido:', message.type);
      }
    } catch (error) {
      console.error('Error procesando mensaje:', error);
    }
  });

  // Manejar desconexión
  ws.on('close', () => {
    console.log(`🔌 Cliente desconectado: ${clientId}`);
    const userInfo = connectedUsers.get(clientId);
    
    if (userInfo && userInfo.callId) {
      // Notificar a otros que este usuario se desconectó
      broadcastToCall(userInfo.callId, {
        type: 'user-left',
        userId: userInfo.userId,
        clientId: clientId
      }, clientId);
    }
    
    connectedUsers.delete(clientId);
  });
});

// Función para enviar mensajes a todos en una llamada excepto al remitente
function broadcastToCall(callId, message, excludeClientId) {
  connectedUsers.forEach((userInfo, clientId) => {
    if (clientId !== excludeClientId && userInfo.callId === callId && userInfo.ws.readyState === WebSocket.OPEN) {
      userInfo.ws.send(JSON.stringify(message));
    }
  });
}

// Función para generar IDs únicos
function generateClientId() {
  return 'client_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

// Puerto (Render asigna automáticamente o usa 10000 por defecto)
const PORT = process.env.PORT || 10000;

server.listen(PORT, () => {
  console.log(`🚀 Servidor corriendo en puerto ${PORT}`);
  console.log(`📡 WebSocket disponible en ws://localhost:${PORT}/ws (local)`);
  console.log(`🌐 HTTP disponible en http://localhost:${PORT}`);
});