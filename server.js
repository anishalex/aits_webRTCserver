var cors = require('cors')
const express = require("express");
const app = express();
const https = require("https");
const fs = require("fs");
const webSocket = require("ws");
var url = require('url');

app.use(cors())
const path = require("path");

const server = https.createServer(
  {
    key: fs.readFileSync(path.resolve(process.env.SSL_DEV_KEY || __dirname+"/omnix.smartyard.com.key")),
    cert: fs.readFileSync(
      path.resolve(process.env.SSL_DEV_CRT || __dirname+"/omnix.smartyard.com.crt")
    ),

  },
  function(request,response)
  {

    pathName= url.parse(request.url).pathname;
    console.log("demo:",pathName);
    if (pathName == '/test')
        filePath = __dirname+'/WebViewer.html';
    if (pathName == '/WebViewer.js')
      filePath = __dirname+'/WebViewer.js';
    if (pathName == '/large')
      filePath = __dirname+'/WebViewerLarge.html';
  if (pathName == '/WebViewerLarge.js')
    filePath = __dirname+'/WebViewerLarge.js';

    //console.log(`filepath is ${filePath}`);
    var extname = path.extname(filePath);
    var contentType = 'text/html';
    switch (extname) {
        case '.js':
            contentType = 'text/javascript';
            break;
        case '.css':
            contentType = 'text/css';
            break;
        case '.json':
            contentType = 'application/json';
            break;
        case '.png':
            contentType = 'image/png';
            break;
        case '.jpg':
            contentType = 'image/jpg';
            break;
        case '.wav':
            contentType = 'audio/wav';
            break;
    }

    fs.readFile(filePath, function(error, content) {
      if (error) {
          if(error.code == 'ENOENT'){
              fs.readFile('/home/aits/projects/aits/video/final_aits_vid/404.html', function(error, content) {
                  response.writeHead(200, { 'Content-Type': contentType });
                  response.end(content, 'utf-8');
              });
          }
          else {
              response.writeHead(500);
              response.end('Sorry, check with the site admin for error: '+error.code+' ..\n');
              response.end();
          }
      }
      else {
          response.writeHead(200, { 'Content-Type': contentType });
          response.end(content, 'utf-8');
      }
  });

  }
);

server.listen(5554, "0.0.0.0", () => {
  console.log("listen on port 5554");
});
const wss = new webSocket.Server({ server: server });
console.log("server started...");

var disconnected = new Array();
const devices_id_map = new Map();
const webclient_id_map = new Map();

//connection messages 
wss.on("connection", (conn, req) => {
  console.log("client connected ");
  conn.isAlive =true;
  conn.on("message", async (message) => {
    const data = JSON.parse(message);
    console.log("DATA:",data["type"],"\n\n\n\n");
    console.log("\n\nmap record webclient_id_map:"+webclient_id_map.size+" devices_id_map:"+devices_id_map.size+"\n\n")
    
    switch (data["type"]) {
      case "keepalive_status":
        // console.log("\n\nalive: ",conn.ID);
        var timestamp = new Date();
        conn.timestmp = timestamp.getTime();
        conn.isAlive = true;
        var send = { type: "message", greet: "keepalive" };
        var cn = devices_id_map.get(conn.id);
        sendData(send,cn)
        break;

        case "register_device":
        devices_id_map.set(data["id"],conn);
        console.log("added device connection to live database");
        conn.id = data["id"];
        break;

      case "register_web_client":
        webclient_id_map.set(data["id"],conn);
        conn.id = data["id"];
        break;

      case "ack":
	console.log("ack");
	break;

      case "list_devices":
        const devices = new Array();
        conn.id = data["id"];
        webclient_id_map.set(data["id"],conn);
        for (let device of devices_id_map.keys())
        {
          devices.push(device);
        }
        var send = {type:"got_devices",data:devices}
        sendData(send,conn);
        break;

      case "list_cameras":
        var send = {type:"list_cameras",browser_id:data["browser_id"]};
        conn.device_id = data["id_of_device"];
        conn.browser_id = data["browser_id"];
        sendData(send,devices_id_map.get(data["id_of_device"]));
        break;

      case "got_cameras":
        var send = {type:"got_cameras",data:data["data"]}; 
        // console.log("GOT ",webclient_id_map.get(data["browser_id"]));
        sendData(send,webclient_id_map.get(data["browser_id"]));
        break;

      case "show_stream":
        console.log("show_stream triggered\n");
        var send = {type:"show_stream",camera_id:data["camera_id"],browser_id:data["browser_id"]};
        console.log("show_stream triggered "+data["id_of_device"]);
        sendData(send,devices_id_map.get(data["id_of_device"]));
        break;
        
      case "sdp":
        // console.log("SDP  :",data);
        if (data["data"]["type"] == "offer") {
          console.log("received offer from gstreamer");
          var cn = webclient_id_map.get(data["browser_id"]);
          var send = { type: "sdp", data: data["data"],camera_id:data["camera_id"] };
          // console.log("CONNECTION :",cn);
          sendData(send, cn);
        } else if (data["data"]["type"] == "answer") {
          console.log("received answer from webclient", conn.clientname);
          var send = { type: "sdp", data: data["data"],camera_id:data["camera_id"],browser_id: data["browser_id"]};
          var cn = devices_id_map.get(data["id_of_device"]);
          sendData(send, cn);
        }
        break;

      case "ice":
        if ("member" in data) {
          console.log("received ICE from device", conn.clientname);
          var send = { type: "ice", data: data["data"], ID: data["ID"],camera_id:data["camera_id"] };
          var cn = webclient_id_map.get(data["browser_id"]);
          sendData(send, cn);
        } else {
          console.log("received ICE from webclient");
          var cn = devices_id_map.get(data["id_of_device"])
          var send = { type: "ice", data: data["data"] ,camera_id:data["camera_id"],browser_id: data["browser_id"]};
          if (cn != undefined) {
            sendData(send, cn);
          }
        }
        break;
    }
  });
  conn.on("close", function (reasonCode, description) {
    disconnected.push(conn);
    console.log("closed..",conn.id);
    if(devices_id_map.has(conn.id))
    {
      console.log("device is closed..",conn.id);
      devices_id_map.delete(conn.id);
      // console.log("device id map ",devices_id_map);
    }
    
    else if(webclient_id_map.has(conn.browser_id))
    {
	    console.log("web client is closed..",conn.device_id);
	    var send = { type: "stop_stream", browser_id: conn.browser_id};
            var cn = devices_id_map.get(conn.device_id)
	    if (cn != undefined) {
		    sendData(send, cn);
	    }
	    webclient_id_map.delete(conn.id);
    }
    

  });
  
  conn.on("error", function(error) {
    console.log("\n-----------------ERROR-------------\n",error.toString())
  });
});


// const interval = setInterval(function keepAliveStatus() {
//     devices_id_map.forEach((value, key) => {
//       var curr_timestmp = new Date().getTime();
//       var diff = curr_timestmp - value.timestmp;
//       if(diff >= 3000) {
//         value.terminate();
//       }
//     });
// },1000);


// const interval = setInterval(function keepalive() {
//     var send = { type: "message", greet: "keepalive" };
//     devices_id_map.forEach((value, key) => {
//       if (!disconnected.includes(value)) {
//         if (value.isAlive === false) return value.terminate();

//         value.isAlive = false;
//         console.log("sending keepalive",value.id)
//         sendData(send,value);
//       }
//       else 
//       {
//         console.log("sending data to device")
//       }
//     });
// },10000);

function sendData(data, connection) {
  if (connection != undefined) {

    if (connection.readyState === connection.OPEN) {
      console.log("connection is open");
      var s = connection.send(JSON.stringify(data));
    } else {
      console.log("connection not open");
    }
  } else {
    console.log("else of senddata");
  }

}

/*
app.get("/", (req, res) => {
  console.log("got get request");
  res.sendFile(path.join(__dirname + "/web-client.html"));
});
*/
