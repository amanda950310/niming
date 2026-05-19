const http = require('http');
const WebSocket = require('ws');
const fs = require('fs');

const server = http.createServer((req, res) => {
  if (req.url === '/') {
    res.writeHead(200, {'Content-Type':'text/html'});
    res.end(fs.readFileSync('./index.html'));
  }
});

const wss = new WebSocket.Server({ server });
let waitList = [];

// 更新在线人数
function sendOnlineNum(){
  const num = wss.clients.size;
  wss.clients.forEach(client=>{
    if(client.readyState === WebSocket.OPEN){
      client.send(JSON.stringify({type:'online',num}));
    }
  })
}

wss.on('connection', (ws) => {
  let selfGender = null;
  let wantGender = null;
  let nick = "匿名用户";
  ws.partner = null;

  sendOnlineNum();

  ws.on('message', (data) => {
    try{
      const msg = JSON.parse(data);

      if(msg.type === 'set'){
        selfGender = msg.self;
        wantGender = msg.want;
        nick = msg.nick || "匿名用户";

        const targetIdx = waitList.findIndex(u => u.want === selfGender && u.self === wantGender);

        if(targetIdx !== -1){
          const partner = waitList.splice(targetIdx,1)[0];
          ws.partner = partner.ws;
          partner.ws.partner = ws;

          ws.send(JSON.stringify({type:'match'}));
          partner.ws.send(JSON.stringify({type:'match'}));
        }else{
          waitList.push({ws, self:selfGender, want:wantGender, nick});
          ws.send(JSON.stringify({type:'waiting'}));
        }
      }

      // 用户主动取消匹配（超时/重新匹配）
      if(msg.type === 'cancelMatch'){
        waitList = waitList.filter(u => u.ws !== ws);
      }

      if(msg.type === 'chat' && ws.partner){
        ws.partner.send(JSON.stringify({
          type:'chat',
          text:msg.text,
          nick:msg.nick
        }));
      }
    }catch(e){}
  });

  ws.on('close', () => {
    waitList = waitList.filter(u => u.ws !== ws);
    if(ws.partner){
      ws.partner.send(JSON.stringify({type:'partnerLeave'}));
      ws.partner.partner = null;
    }
    sendOnlineNum();
  });
});

server.listen(3000, ()=>{
  console.log('聊天网站运行：http://localhost:3000');
});