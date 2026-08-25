#ifndef APP_HTTPD_H
#define APP_HTTPD_H

#include <WiFi.h>
#include "esp_http_server.h"

// Function to start the camera server (to be called from CameraWebServer.ino)
void startCameraServer();

#endif // APP_HTTPD_H