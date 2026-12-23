import ws from 'k6/ws';
import { check } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const msgSent = new Counter('messages_sent');
const msgReceived = new Counter('messages_received');
const msgLatency = new Trend('message_latency_ms');

export const options = {
  vus: 100,
  duration: '2m',
  thresholds: {
    messages_sent: ['count > 1000'],
    message_latency_ms: ['p(95)<200'],
  },
};

export default function () {

  const username = `user_${__VU}_${__ITER}`;
  const url = `ws://localhost:8000/ws/${username}`;
  const sendTime = {};

  const res = ws.connect(url, {}, function (socket) {
    socket.on('open', () => {

      const intervalId = socket.setInterval(() => {
        const id = Date.now().toString();
        sendTime[id] = Date.now();
        socket.send(JSON.stringify({
          type: 'message',
          username: username,
          text: `test-${id}`,
          timestamp: new Date().toISOString(),
        }));
        msgSent.add(1);
      }, 1000);

      socket.setTimeout(() => {
        socket.clearInterval(intervalId);
        socket.close();
      }, 30000);
    });

    socket.on('message', (data) => {
      try {
        const msg = JSON.parse(data);

        if (msg.text && msg.text.startsWith('test-')) {
          const id = msg.text.replace('test-', '');
          if (sendTime[id]) {
            msgLatency.add(Date.now() - sendTime[id]);
            delete sendTime[id];
            msgReceived.add(1);
          }
        }
      } catch (e) {
 
      }
    });

    socket.on('error', (e) => {
      console.error(`WebSocket error: ${e.error()}`);
    });
  });

  check(res, { 'Connected successfully': (r) => r && r.status === 101 });
}