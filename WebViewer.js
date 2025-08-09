var websocketConnection; 
var webrtcConfiguration; 
const randId = Math.random().toString(36).substring(2,7);
const webId = "web_"+randId;
carId = 0;
const playerid_peerConn = new Map();
const webrtcconn_object = new Map();

var global_camera_list = ""

console.log("WEBVIEWER.");
handleDataChannelMessageReceived = (event) =>{
  console.log("dataChannel.OnMessage:",event.target.label);

  if (event.target.label != undefined) {
    var objectwebrtc = playerid_peerConn.get(event.target.label);
    if (objectwebrtc != undefined) {
      objectwebrtc.pingReceived = true;
    }
  }
};

handleDataChannelOpen = (event) =>{
  console.log("dataChannel.OnOpen",event.target.label);
  if (event.target.label != undefined) {
    var objectwebrtc = playerid_peerConn.get(event.target.label);
    if (objectwebrtc != undefined) {
      objectwebrtc.dataChannelOpen = true;
    }
  }
};

handleDataChannelError = (error) =>{
  console.log("dataChannel.OnError:");
};

handleDataChannelClose = (event) =>{
  console.log("dataChannel.OnClose");
}; 

function sendMessageOnDataChannel() {
  const camera_type = ["face", "hand", "road"];
  console.error("sendMessageOnDataChannel "+playerid_peerConn.size+"\n");

  for (var i = 0; i < playerid_peerConn.size; i++) {
    var cam_name = camera_type[i];
    var objectwebrtc = playerid_peerConn.get(cam_name);

    if (objectwebrtc != undefined) {
      if (objectwebrtc.dataChannelOpen == true) {

        if (objectwebrtc.pingReceived == true) {
          //ping received
          console.error("send messafge "+cam_name+"\n");
          objectwebrtc.dataChannel.send("ping pong");
          objectwebrtc.pingReceived = false;
        } else {
          //need to reconnect
          objectwebrtc.doClose();
          webrtcconn_object.delete(objectwebrtc);
          playerid_peerConn.delete(cam_name);
          requestCam(cam_name);
        }
      }
    }  
  }
}

class webrtc
{
  constructor(playerid)
  {
    this.playerid = playerid;
    this.webrtcPeerConn = null;
    this.html5VideoElement = null;
    this.iceCandidates = [];
    this.cameraid = null;
    this.deviceid = null;
    this.dataChannel = null;
    this.pingReceived = true;
    this.dataChannelOpen = false;
  }
  

  addDataChannel() {
    this.dataChannel = this.webrtcPeerConn.createDataChannel(this.cameraid, null);
    console.log('adding local data channel with label', this.cameraid)
    this.dataChannel.onopen = handleDataChannelOpen;
    this.dataChannel.onmessage = handleDataChannelMessageReceived;
    this.dataChannel.onerror = handleDataChannelError;
    this.dataChannel.onclose = handleDataChannelClose;
  }

  createConnection()
  {
	  //console.log ("@@@@@@@@@@@@@@@@@@@@@           " +JSON.stringify(webrtcConfiguration));	  
	  // var config = {'iceServers': [{'urls': 'turn:20.94.88.251:3478', 'username': 'test', 'credential': 'test'}]};        
    var config = {'iceServers': [{'urls': 'turn:omnix.smartyard.com:3478', 'username': 'test1', 'credential': 'test1'}]};        
	  this.webrtcPeerConn = new RTCPeerConnection(config); 
	  console.log("CreateConnection ",this.camera_id);

    	  this.addDataChannel();
  }

  onIncomingSDP(sdp) { 
    this.webrtcPeerConn.setRemoteDescription(sdp).catch(reportError);  
    this.webrtcPeerConn.createAnswer().then((answer)=>this.webrtcPeerConn.setLocalDescription(answer)).then(()=>{
    websocketConnection.send(JSON.stringify({ type: "sdp", "data": this.webrtcPeerConn.localDescription ,"camera_id":this.cameraid,"id_of_device":this.deviceid, "browser_id":webId}));       
    });
  }

  onIncomingICE(ice) { 
    var candidate = new RTCIceCandidate(ice); 
    console.log("Incoming ICE: " + JSON.stringify(ice)); 
    this.webrtcPeerConn.addIceCandidate(candidate).catch(reportError);
    //this.iceCandidates.push(candidate)  
  }

  onAddRemoteStream(event) { 
    console.log("id received is :",event);
    console.log("werbrtc connection :",event.srcElement);
    var object = webrtcconn_object.get(event.srcElement);
    object.html5VideoElement.srcObject = event.streams[0]; 
  }

  onIceCandidate(event) {   
    if (event.candidate == null) 
      return; 
  
    console.log("Sending ICE candidate out: " + JSON.stringify(event.candidate)); 
    var object = webrtcconn_object.get(event.srcElement);
    websocketConnection.send(JSON.stringify({ "type": "ice", "data": event.candidate ,"sender_type":"webclient","camera_id":object.cameraid,"id_of_device":object.deviceid, "browser_id":webId})); 
  }

  doClose() {
    console.log("remove old element\n");
    this.webrtcPeerConn.close();
    const node = document.getElementById("videoArea");
    node.removeChild(this.html5VideoElement);
  }

  onConnectionStateChange(event) {   
    switch(this.connectionState) {
      case "new":
      case "checking":
        console.error("Connecting…");
        break;
      case "connected":
        console.error("Online");
        break;
      case "disconnected":
        console.error("Disconnecting…");
        break;
      case "closed":
        console.error("Offline");
        break;
      case "failed":
        console.error("Error");
        break;
      default:
        console.error("Unknown");
        break;
    }
  }
}

function requestCam(cameraid) {

    var tmpwebrtc = playerid_peerConn.get(cameraid);

    if (tmpwebrtc != undefined)
    {
      webrtcconn_object.delete(tmpwebrtc);
      playerid_peerConn.delete(cameraid);
      delete tmpwebrtc;
    }

    let webrtcConn = new webrtc(cameraid);
    webrtcConn.cameraid = cameraid;
    webrtcConn.deviceid = carId
    webrtcConn.createConnection();

    webrtcConn.webrtcPeerConn.ontrack = webrtcConn.onAddRemoteStream;
    webrtcConn.webrtcPeerConn.onicecandidate = webrtcConn.onIceCandidate;
    webrtcConn.webrtcPeerConn.onconnectionstatechange = webrtcConn.onConnectionStateChange;

    webrtcconn_object.set(webrtcConn.webrtcPeerConn,webrtcConn);
    console.log(webrtcconn_object);

    playerid_peerConn.set(cameraid,webrtcConn);
    websocketConnection.send(JSON.stringify({"type":"show_stream",
    "id_of_device":webrtcConn.deviceid,
    "browser_id":webId,
    "camera_id":webrtcConn.cameraid}));


    //create HTML element
    let elem = document.createElement("video");
    elem.setAttribute("id",cameraid);
    if(cameraid=="face"){
      elem.setAttribute("width","320");
      elem.setAttribute("height","180");
    }
    else {
      elem.setAttribute("width","160");
      elem.setAttribute("height","90");
    }
    elem.controls = true;
    elem.autoplay = true;
    elem.muted = true;
    elem.playsInline = true;

    //append element in video area
    const node = document.getElementById("videoArea");
    node.appendChild(elem);

    webrtcConn.html5VideoElement = elem;
}


function addCamerasOnPage(camera_list) {
    const node = document.getElementById("videoArea");
    console.log(camera_list)
    for (i = 0; i < camera_list.length; i++) {
        requestCam(camera_list[i]);
    }
}

function reOrderCameras(inputArray) {
  const order = ["face", "hand", "road"];
  return order.filter(item => inputArray.includes(item));
}


/*Server Message handler*/
function onServerMessage(event) { 
    var msg; 
  
    console.log ("@@@@@@@@@ Server Message "+ event.data);	
    try { 
      msg = JSON.parse(event.data); 
    } catch (e) { 
      return; 
    } 
  
    switch (msg.type) { 
      case "sdp":
        if ("camera_id" in msg)
        {
          var objectwebrtc = playerid_peerConn.get(msg.camera_id);
          if (objectwebrtc != undefined)
          {
            console.log("adding SDP\n\n")
            console.log("objwebrtc :",objectwebrtc);
            objectwebrtc.onIncomingSDP(msg.data);
  
          }
        } 
      break;
  
      case "ice":
      if ("camera_id" in msg)
      {
        var objectwebrtc = playerid_peerConn.get(msg.camera_id);
  
        if (objectwebrtc != undefined)
        {
          console.log("adding ICE\n\n")
          objectwebrtc.onIncomingICE(msg.data);
        }
      } 
      break; 
    
      case "got_cameras":
	camera_list=reOrderCameras(msg.data)
        global_camera_list = camera_list;
        addCamerasOnPage(camera_list);
      break;
      
      default: break; 
    } 
  }   

/*Initiate websocket connection*/
function initServerConnection(hostname, port, path, reportErrorCB) { 
    //var config = {'iceServers': [{'urls': 'turn:192.168.0.177:3478', 'username': 'test1', 'credential': 'test1'}]};        
    var l = window.location;
    var wsHost = (hostname != undefined) ? hostname : l.hostname; 
    var wsPort = (port != undefined) ? port : l.port; 
    var wsPath = (path != undefined) ? path : "ws"; 
    if (wsPort) 
      wsPort = ":" + wsPort; 

    // var wsUrl = "wss://10.8.0.18:5554"; 
    var wsUrl = "wss://omnix.smartyard.com:5554"; 
    //webrtcConfiguration = config; 
    reportError = (reportErrorCB != undefined) ? reportErrorCB : function(text) {}; 
  
    websocketConnection = new WebSocket(wsUrl); 
    console.log(websocketConnection)
    
    console.log("connected clientIIII")
    websocketConnection.onopen = function(event) {
        websocketConnection.send(JSON.stringify({"type":"register_web_client",id:webId}));
        websocketConnection.send(JSON.stringify({"type":"list_cameras","id_of_device":carId,"browser_id":webId}));
    }
    
    websocketConnection.onclose = function(event) {
          console.log("WebSocket is closed now.");
    };
    websocketConnection.addEventListener("message", onServerMessage); 
}


window.onload = function() { 

    //pars url parameters
    const queryString = window.location.search;
    console.log(queryString);    
    const urlParams = new URLSearchParams(queryString);
    carId = "car"+urlParams.get('car');


    initServerConnection(null, null, null, function (errmsg) { console.error(errmsg); });   
}

myTimeout = setInterval(sendMessageOnDataChannel, 2000);
