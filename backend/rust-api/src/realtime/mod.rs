use serde::{Deserialize, Serialize};
use worker::*;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RealtimeEvent {
    #[serde(rename = "type")]
    pub event_type: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub order_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub restaurant_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rider_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub customer_id: Option<String>,
    pub payload: serde_json::Value,
    pub timestamp: String,
}

#[durable_object]
pub struct RealtimeHub {
    state: State,
    #[allow(dead_code)]
    env: Env,
}

impl DurableObject for RealtimeHub {
    fn new(state: State, env: Env) -> Self {
        Self { state, env }
    }

    async fn fetch(&self, mut req: Request) -> Result<Response> {
        let url = req.url()?;
        if url.path().ends_with("/broadcast") && req.method() == Method::Post {
            let text = req.text().await?;
            for ws in self.state.get_websockets() {
                let _ = ws.send_with_str(&text);
            }
            return Response::ok("broadcasted");
        }

        if req.headers().get("Upgrade")?.as_deref() == Some("websocket") {
            let pair = WebSocketPair::new()?;
            self.state.accept_web_socket(&pair.server);
            return Response::from_websocket(pair.client);
        }

        Response::error("Expected WebSocket upgrade or POST /broadcast", 400)
    }
}

pub async fn publish_event(env: &Env, channel: &str, event: RealtimeEvent) {
    let Ok(ns) = env.durable_object("REALTIME_HUB") else {
        return;
    };
    let Ok(id) = ns.id_from_name(channel) else {
        return;
    };
    let Ok(stub) = id.get_stub() else {
        return;
    };
    let Ok(body) = serde_json::to_string(&event) else {
        return;
    };
    let mut init = RequestInit::new();
    init.with_method(Method::Post);
    init.with_body(Some(body.into()));
    if let Ok(req) = Request::new_with_init("https://realtime.internal/broadcast", &init) {
        let _ = stub.fetch_with_request(req).await;
    }
}
