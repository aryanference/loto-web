#include <WiFi.h>
#include "esp_camera.h"
#include "app_httpd.h"

// WiFi settings
const char* ssid = "YOUR_SSID";
const char* password = "YOUR_PASSWORD";

// Event logging structure (as per requirement)
struct AccessEvent {
  unsigned long timestamp;
  int userId;
  const char* type;   // "granted", "denied", "card_tapped", "supervisor"
};
#define EVENT_LOG_SIZE 50
AccessEvent eventLog[EVENT_LOG_SIZE];
int eventLogIndex = 0;

// Function to add an event to the log and optionally push to SSE clients
void logAccessEvent(unsigned long timestamp, int userId, const char* type) {
  // Add to ring buffer
  eventLog[eventLogIndex].timestamp = timestamp;
  eventLog[eventLogIndex].userId = userId;
  eventLog[eventLogIndex].type = type;
  eventLogIndex = (eventLogIndex + 1) % EVENT_LOG_SIZE;

  // TODO: If SSE is implemented, push event to connected clients
  // For now, we can also print to Serial for debugging
  Serial.printf("Event: %lu, userId: %d, type: %s\n", timestamp, userId, type);
}

// Placeholder for RFID checking function
void checkRFID() {
  // This function would be called periodically to check for RFID tags
  // When a card is tapped, we would log an event and possibly trigger face recognition
  // For now, we'll simulate a card tap every 10 seconds for testing
  static unsigned long lastCheck = 0;
  if (millis() - lastCheck > 10000) {
    lastCheck = millis();
    // Simulate a card tap with userId 1
    logAccessEvent(millis(), 1, "card_tapped");
    // Then we would run face recognition
    run_face_recognition();
  }
}

// Placeholder for face recognition function
void run_face_recognition() {
  // This function would run face recognition on the current camera frame
  // If the face matches a known user (and the card_tapped event just happened for that user),
  // then grant access and log an event.
  // For now, we'll simulate a successful recognition after a delay
  static unsigned long lastRecognition = 0;
  if (millis() - lastRecognition > 5000) {
    lastRecognition = millis();
    // Simulate a successful face match for userId 1
    logAccessEvent(millis(), 1, "granted");
    // TODO: Unlock the door (relay control)
  }
}

void setup() {
  Serial.begin(115200);
  Serial.setDebugOutput(true);
  Serial.println();

  // Camera configuration (example for AI Thinker model)
  camera_config_t config;
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer = LEDC_TIMER_0;
  config.pin_d0 = Y2_GPIO_NUM;
  config.pin_d1 = Y3_GPIO_NUM;
  config.pin_d2 = Y4_GPIO_NUM;
  config.pin_d3 = Y5_GPIO_NUM;
  config.pin_d4 = Y6_GPIO_NUM;
  config.pin_d5 = Y7_GPIO_NUM;
  config.pin_d6 = Y8_GPIO_NUM;
  config.pin_d7 = Y9_GPIO_NUM;
  config.pin_xclk = XCLK_GPIO_NUM;
  config.pin_pclk = PCLK_GPIO_NUM;
  config.pin_vsync = VSYNC_GPIO_NUM;
  config.pin_href = HREF_GPIO_NUM;
  config.pin_sscb_sda = SIOD_GPIO_NUM;
  config.pin_sscb_scl = SIOC_GPIO_NUM;
  config.pin_pwdn = PWDN_GPIO_NUM;
  config.pin_reset = RESET_GPIO_NUM;
  config.xclk_freq_hz = 20000000;
  config.pixel_format = PIXFORMAT_JPEG;
  config.frame_size = FRAMESIZE_UXGA;
  config.jpeg_quality = 10;
  config.fb_count = 2;

  // Camera init
  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    Serial.printf("Camera init failed with error 0x%x", err);
    return;
  }

  // WiFi connection
  WiFi.begin(ssid, password);
  WiFi.setHostname("ESP32-EYE"); // Set hostname for mDNS
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("");
  Serial.println("WiFi connected");

  // Start the camera server
  startCameraServer();

  Serial.print("Camera Ready! Use 'http://");
  Serial.print(WiFi.localIP());
  Serial.println("' to connect");
}

void loop() {
  // Put periodic tasks here, like checking RFID
  checkRFID();
  delay(10); // Small delay to avoid watchdog trigger
}