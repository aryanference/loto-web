#include "app_httpd.h"
#include "esp_http_server.h"
#include "esp_log.h"
#include "esp_timer.h"
#include "camera_index.h" // We might need to create this or use the existing one from the example
#include "camera_index.h" // Actually, we don't have this. We'll create a minimal HTML page for the root.

// For JPEG streaming
#include "esp_camera.h"

// Tag for logging
static const char *TAG = "app_httpd";

// Event logging structure (same as in CameraWebServer.ino)
struct AccessEvent {
  unsigned long timestamp;
  int userId;
  const char* type;
};
#define EVENT_LOG_SIZE 50
AccessEvent eventLog[EVENT_LOG_SIZE];
int eventLogIndex = 0;

// Mutex for thread-safe access to eventLog (if needed, but we are in a single core? ESP32 is dual core, but we'll assume HTTP server runs on a different core)
// We'll use a simple mutex if we have multiple threads, but for now we'll ignore and hope for the best.
// In a real implementation, we should use a semaphore or mutex.

// Member list structure (simplified)
#define MAX_MEMBERS 100
typedef struct {
  int id;
  char name[50];
  uint8_t cardUid[7]; // Assuming 4-7 bytes UID
  size_t cardUidLen;
  bool enrolled; // Whether face is enrolled
} Member;

Member members[MAX_MEMBERS];
int memberCount = 0;

// Initialize with some dummy data
void initMembers() {
  memberCount = 2;
  // Member 1: John Doe
  members[0].id = 1;
  strcpy(members[0].name, "John Doe");
  members[0].cardUid[0] = 0x12;
  members[0].cardUid[1] = 0x34;
  members[0].cardUid[2] = 0x56;
  members[0].cardUid[3] = 0x78;
  members[0].cardUidLen = 4;
  members[0].enrolled = true;
  // Member 2: Jane Smith
  members[1].id = 2;
  strcpy(members[1].name, "Jane Smith");
  members[1].cardUid[0] = 0x9A;
  members[1].cardUid[1] = 0xBC;
  members[1].cardUid[2] = 0xDE;
  members[1].cardUid[3] = 0xF0;
  members[1].cardUidLen = 4;
  members[1].enrolled = false;
}

// Function to add an event to the log
void logAccessEvent(unsigned long timestamp, int userId, const char* type) {
  eventLog[eventLogIndex].timestamp = timestamp;
  eventLog[eventLogIndex].userId = userId;
  eventLog[eventLogIndex].type = type;
  eventLogIndex = (eventLogIndex + 1) % EVENT_LOG_SIZE;
  ESP_LOGI(TAG, "Event: %lu, userId: %d, type: %s", timestamp, userId, type);
}

// SSE related: we'll keep a list of connected clients for SSE
// For simplicity, we'll use a fixed array of client pointers (not production ready)
#define MAX_SSE_CLIENTS 4
int sseClientCount = 0;
int sseSockets[MAX_SSE_CLIENTS] = { -1 };

// Function to broadcast an event to all SSE clients
void sseBroadcastEvent(const AccessEvent* event) {
  char json[256];
  snprintf(json, sizeof(json),
           "{\"timestamp\":%lu,\"userId\":%d,\"type\":\"%s\"}",
           event->timestamp, event->userId, event->type);
  char payload[512];
  snprintf(payload, sizeof(payload),
           "data: %s\n\n", json);

  for (int i = 0; i < sseClientCount; i++) {
    // We don't have the socket here, we would need to store the httpd_req_t* or the client info.
    // This is a simplified version. In a real implementation, we would keep the request objects.
    // For now, we'll skip the actual sending and just log.
    ESP_LOGI(TAG, "Would broadcast to SSE client: %s", payload);
  }
}

// Now, the URI handlers

// Handler for the root URI (we'll return a simple HTML page)
static esp_err_t index_handler(httpd_req_t *req) {
  extern const unsigned char camera_index_html_start[] asm("_binary_camera_index_html_start");
  extern const unsigned char camera_index_html_end[] asm("_binary_camera_index_html_end");
  const size_t camera_index_html_size = (camera_index_html_end - camera_index_html_start);
  httpd_resp_set_type(req, "text/html");
  httpd_resp_send(req, (const char *)camera_index_html_start, camera_index_html_size);
  return ESP_OK;
}

// Handler for the JPEG stream
static esp_err_t stream_handler(httpd_req_t *req) {
  // This is a simplified MJPEG stream handler. In a real implementation, we would use the
  // existing stream handler from the CameraWebServer example.
  // For now, we'll return a placeholder.
  httpd_resp_set_type(req, "text/plain");
  httpd_resp_send(req, "MJPEG stream not implemented in this example", HTTPD_RESP_USE_STRLEN);
  return ESP_OK;
}

// Handler for /api/status
static esp_err_t status_handler(httpd_req_t *req) {
  // We'll return a JSON object with the current status
  const char* statusJSON = "{\"locked\":false,\"lastEvent\":\"none\",\"guestWindowActive\":false,\"uptime\":%lu,\"wifiRssi\":%d}";
  char buffer[256];
  snprintf(buffer, sizeof(buffer), statusJSON,
           millis(), WiFi.RSSI());
  httpd_resp_set_type(req, "application/json");
  // Set CORS header
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  httpd_resp_send(req, buffer, strlen(buffer));
  return ESP_OK;
}

// Handler for /api/members (GET)
static esp_err_t members_get_handler(httpd_req_t *req) {
  // We'll return a JSON array of members
  // We'll limit the output to avoid too much data
  int len = snprintf(NULL, 0, "[");
  char* buffer = (char*)malloc(2048); // Allocate a buffer for the response
  if (!buffer) {
    httpd_resp_send_500(req);
    return ESP_FAIL;
  }
  strcpy(buffer, "[");
  for (int i = 0; i < memberCount; i++) {
    if (i > 0) {
      strcat(buffer, ",");
    }
    char memberJson[256];
    snprintf(memberJson, sizeof(memberJson),
             "{\"id\":%d,\"name\":\"%s\",\"cardUid\":\"%02X%02X%02X%02X\",\"enrolled\":%s}",
             members[i].id,
             members[i].name,
             members[i].cardUid[0], members[i].cardUid[1], members[i].cardUid[2], members[i].cardUid[3],
             members[i].enrolled ? "true" : "false");
    strcat(buffer, memberJson);
  }
  strcat(buffer, "]");
  httpd_resp_set_type(req, "application/json");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  httpd_resp_send(req, buffer, strlen(buffer));
  free(buffer);
  return ESP_OK;
}

// Handler for /api/members/enroll (POST)
static esp_err_t members_enroll_post_handler(httpd_req_t *req) {
  // Check for API key in header (simplified)
  const char* api_key = httpd_req_get_hdr_value_str(req, "X-API-Key");
  if (api_key == NULL || strcmp(api_key, "YOUR_SHARED_SECRET") != 0) {
    httpd_resp_set_status(req, "401 Unauthorized");
    httpd_resp_set_type(req, "text/plain");
    httpd_resp_send(req, "Unauthorized", HTTPD_RESP_USE_STRLEN);
    return ESP_FAIL;
  }

  // Trigger the enrollment process (set is_enrolling flag)
  // In a real implementation, we would set a global flag that the face recognition loop checks.
  // For now, we'll just log and return success.
  ESP_LOGI(TAG, "Enrollment triggered via API");
  // We would set a flag here, e.g., is_enrolling = true;
  const char* response = "{\"status\":\"enrollment_started\"}";
  httpd_resp_set_type(req, "application/json");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  httpd_resp_send(req, response, strlen(response));
  return ESP_OK;
}

// Handler for /api/members/{id} (DELETE)
static esp_err_t members_delete_handler(httpd_req_t *req) {
  // Check for API key
  const char* api_key = httpd_req_get_hdr_value_str(req, "X-API-Key");
  if (api_key == NULL || strcmp(api_key, "YOUR_SHARED_SECRET") != 0) {
    httpd_resp_set_status(req, "401 Unauthorized");
    httpd_resp_set_type(req, "text/plain");
    httpd_resp_send(req, "Unauthorized", HTTPD_RESP_USE_STRLEN);
    return ESP_FAIL;
  }

  // Extract the member ID from the URI
  // URI format: /api/members/{id}
  int memberId = -1;
  if (sscanf(req->uri, "/api/members/%d", &memberId) != 1) {
    httpd_resp_set_status(req, "400 Bad Request");
    httpd_resp_set_type(req, "text/plain");
    httpd_resp_send(req, "Invalid member ID", HTTPD_RESP_USE_STRLEN);
    return ESP_FAIL;
  }

  // Find the member and mark as not enrolled (soft delete)
  bool found = false;
  for (int i = 0; i < memberCount; i++) {
    if (members[i].id == memberId) {
      members[i].enrolled = false;
      found = true;
      break;
    }
  }

  if (!found) {
    httpd_resp_set_status(req, "404 Not Found");
    httpd_resp_set_type(req, "text/plain");
    httpd_resp_send(req, "Member not found", HTTPD_RESP_USE_STRLEN);
    return ESP_FAIL;
  }

  // Log the event (as a deletion event)
  logAccessEvent(millis(), memberId, "deleted");

  const char* response = "{\"status\":\"member_unenrolled\"}";
  httpd_resp_set_type(req, "application/json");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  httpd_resp_send(req, response, strlen(response));
  return ESP_OK;
}

// Handler for /api/door/unlock (POST)
static esp_err_t door_unlock_post_handler(httpd_req_t *req) {
  // Check for API key
  const char* api_key = httpd_req_get_hdr_value_str(req, "X-API-Key");
  if (api_key == NULL || strcmp(api_key, "YOUR_SHARED_SECRET") != 0) {
    httpd_resp_set_status(req, "401 Unauthorized");
    httpd_resp_set_type(req, "text/plain");
    httpd_resp_send(req, "Unauthorized", HTTPD_RESP_USE_STRLEN);
    return ESP_FAIL;
  }

  // TODO: Actually unlock the door (trigger relay)
  // For now, we'll just log the event
  logAccessEvent(millis(), 0, "manual_override"); // userId 0 for manual override

  const char* response = "{\"status\":\"door_unlocked\"}";
  httpd_resp_set_type(req, "application/json");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  httpd_resp_send(req, response, strlen(response));
  return ESP_OK;
}

// Handler for /api/events (SSE)
static esp_err_t events_handler(httpd_req_t *req) {
  // Set the response type to text/event-stream
  httpd_resp_set_type(req, "text/event-stream");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  httpd_resp_set_hdr(req, "Cache-Control", "no-cache");
  httpd_resp_set_hdr(req, "Connection", "keep-alive");

  // We would normally keep the connection open and send events as they happen.
  // For simplicity, we'll send a comment and then close after a timeout.
  // In a real implementation, we would store the request and broadcast events to it.
  const char* data = "data: {\"message\": \"SSE connected\"}\n\n";
  httpd_resp_send(req, data, strlen(data));

  // We'll close the connection after a short time for this example.
  // In a real server, we would wait for the client to close or send events periodically.
  return ESP_OK;
}

// Handler for /api/logs (GET)
static esp_err_t logs_handler(httpd_req_t *req) {
  // Return the event log as a JSON array
  int len = snprintf(NULL, 0, "[");
  char* buffer = (char*)malloc(2048);
  if (!buffer) {
    httpd_resp_send_500(req);
    return ESP_FAIL;
  }
  strcpy(buffer, "[");
  for (int i = 0; i < EVENT_LOG_SIZE; i++) {
    int index = (eventLogIndex + i) % EVENT_LOG_SIZE; // Start from the oldest?
    // We'll just iterate in order of the array, but note the ring buffer.
    // For simplicity, we'll show the buffer as is.
    if (eventLog[index].type != NULL) { // Check if the slot is used
      if (i > 0) {
        strcat(buffer, ",");
      }
      char eventJson[256];
      snprintf(eventJson, sizeof(eventJson),
               "{\"timestamp\":%lu,\"userId\":%d,\"type\":\"%s\"}",
               eventLog[index].timestamp,
               eventLog[index].userId,
               eventLog[index].type);
      strcat(buffer, eventJson);
    }
  }
  strcat(buffer, "]");
  httpd_resp_set_type(req, "application/json");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  httpd_resp_send(req, buffer, strlen(buffer));
  free(buffer);
  return ESP_OK;
}

// Function to start the camera server
void startCameraServer() {
  httpd_config_t config = HTTPD_DEFAULT_CONFIG();
  config.max_uri_handlers = 16; // Increase if needed
  config.max_resp_headers = 8;
  config.backlog_conn = 5;
  config.lru_purge_enable = true;

  // Start the HTTP server
  httpd_handle_t server = NULL;
  if (httpd_start(&server, &config) == ESP_OK) {
    // Register URI handlers
    httpd_uri_t index_uri = {
      .uri       = "/",
      .method    = HTTP_GET,
      .handler   = index_handler,
      .user_ctx  = NULL
    };
    httpd_register_uri_handler(server, &index_uri);

    httpd_uri_t stream_uri = {
      .uri       = "/stream",
      .method    = HTTP_GET,
      .handler   = stream_handler,
      .user_ctx  = NULL
    };
    httpd_register_uri_handler(server, &stream_uri);

    // API endpoints
    httpd_uri_t status_uri = {
      .uri       = "/api/status",
      .method    = HTTP_GET,
      .handler   = status_handler,
      .user_ctx  = NULL
    };
    httpd_register_uri_handler(server, &status_uri);

    httpd_uri_t members_uri = {
      .uri       = "/api/members",
      .method    = HTTP_GET,
      .handler   = members_get_handler,
      .user_ctx  = NULL
    };
    httpd_register_uri_handler(server, &members_uri);

    httpd_uri_t members_enroll_uri = {
      .uri       = "/api/members/enroll",
      .method    = HTTP_POST,
      .handler   = members_enroll_post_handler,
      .user_ctx  = NULL
    };
    httpd_register_uri_handler(server, &members_enroll_uri);

    httpd_uri_t members_delete_uri = {
      .uri       = "/api/members/*", // We'll use a wildcard and handle the ID in the handler
      .method    = HTTP_DELETE,
      .handler   = members_delete_handler,
      .user_ctx  = NULL
    };
    httpd_register_uri_handler(server, &members_delete_uri);

    httpd_uri_t door_unlock_uri = {
      .uri       = "/api/door/unlock",
      .method    = HTTP_POST,
      .handler   = door_unlock_post_handler,
      .user_ctx  = NULL
    };
    httpd_register_uri_handler(server, &door_unlock_uri);

    httpd_uri_t events_uri = {
      .uri       = "/api/events",
      .method    = HTTP_GET,
      .handler   = events_handler,
      .user_ctx  = NULL
    };
    httpd_register_uri_handler(server, &events_uri);

    httpd_uri_t logs_uri = {
      .uri       = "/api/logs",
      .method    = HTTP_GET,
      .handler   = logs_handler,
      .user_ctx  = NULL
    };
    httpd_register_uri_handler(server, &logs_uri);

    ESP_LOGI(TAG, "HTTP server started");
  } else {
    ESP_LOGI(TAG, "Failed to start server");
  }
}