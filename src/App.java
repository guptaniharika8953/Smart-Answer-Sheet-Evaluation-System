import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Duration;
import java.util.Map;

/**
 * Answer Sheet Evaluator: a tiny local web server written with the JDK only.
 *
 *  - Serves the web interface from the "web" folder.
 *  - GET  /api/status    tells the page whether an API key is configured.
 *  - POST /api/evaluate  forwards the page's request to the Claude API,
 *                        adding the API key so it never reaches the browser.
 *
 * Needs Java 11 or newer. Run from the project folder (the one containing "web").
 */
public class App {

    private static final String API_URL = "https://api.anthropic.com/v1/messages";
    private static final String API_VERSION = "2023-06-01";
    private static final int MAX_REQUEST_BYTES = 30 * 1024 * 1024;

    private static final Map<String, String> TYPES = Map.of(
            "html", "text/html; charset=utf-8",
            "css", "text/css; charset=utf-8",
            "js", "text/javascript; charset=utf-8",
            "json", "application/json; charset=utf-8",
            "svg", "image/svg+xml",
            "png", "image/png",
            "ico", "image/x-icon");

    private static final HttpClient CLIENT = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(15))
            .build();

    private static String apiKey;
    private static Path webRoot;

    public static void main(String[] args) throws IOException {
        apiKey = loadApiKey();
        webRoot = Paths.get("web").toAbsolutePath().normalize();
        if (!Files.isDirectory(webRoot)) {
            System.err.println("Cannot find the 'web' folder at " + webRoot);
            System.err.println("Run the program from the project folder (the one that contains 'web').");
            System.exit(1);
        }

        int port = 8080;
        String portEnv = System.getenv("PORT");
        if (portEnv != null && !portEnv.isBlank()) {
            port = Integer.parseInt(portEnv.trim());
        }

        // Bind to this computer only, so nobody else on the network can use your API key.
        HttpServer server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), port), 0);
        server.createContext("/api/status", App::handleStatus);
        server.createContext("/api/evaluate", App::handleEvaluate);
        server.createContext("/", App::handleStatic);
        server.setExecutor(java.util.concurrent.Executors.newFixedThreadPool(8));
        server.start();

        System.out.println("Answer Sheet Evaluator is running.");
        System.out.println("Open http://localhost:" + port + " in your browser.");
        if (apiKey.isEmpty()) {
            System.out.println("WARNING: no API key found. Set ANTHROPIC_API_KEY or create api-key.txt (see README.md).");
        }
    }

    /** Reads the key from ANTHROPIC_API_KEY, or from api-key.txt in the project folder. */
    private static String loadApiKey() {
        String fromEnv = System.getenv("ANTHROPIC_API_KEY");
        if (fromEnv != null && !fromEnv.isBlank()) {
            return fromEnv.trim();
        }
        Path file = Paths.get("api-key.txt");
        if (Files.isRegularFile(file)) {
            try {
                return Files.readString(file, StandardCharsets.UTF_8).trim();
            } catch (IOException e) {
                System.err.println("Could not read api-key.txt: " + e.getMessage());
            }
        }
        return "";
    }

    private static void handleStatus(HttpExchange ex) throws IOException {
        if (!"GET".equals(ex.getRequestMethod())) {
            send(ex, 405, "application/json", "{\"error\":\"method not allowed\"}");
            return;
        }
        send(ex, 200, "application/json", "{\"keyConfigured\":" + !apiKey.isEmpty() + "}");
    }

    private static void handleEvaluate(HttpExchange ex) throws IOException {
        try {
            if (!"POST".equals(ex.getRequestMethod())) {
                send(ex, 405, "application/json", "{\"error\":\"method not allowed\"}");
                return;
            }
            if (apiKey.isEmpty()) {
                send(ex, 401, "application/json", "{\"error\":\"No API key configured on the server.\"}");
                return;
            }

            byte[] body;
            try (InputStream in = ex.getRequestBody()) {
                body = in.readNBytes(MAX_REQUEST_BYTES + 1);
            }
            if (body.length > MAX_REQUEST_BYTES) {
                send(ex, 413, "application/json", "{\"error\":\"Image is too large.\"}");
                return;
            }

            HttpRequest request = HttpRequest.newBuilder(URI.create(API_URL))
                    .timeout(Duration.ofSeconds(180))
                    .header("content-type", "application/json")
                    .header("x-api-key", apiKey)
                    .header("anthropic-version", API_VERSION)
                    .POST(HttpRequest.BodyPublishers.ofByteArray(body))
                    .build();

            HttpResponse<byte[]> response = CLIENT.send(request, HttpResponse.BodyHandlers.ofByteArray());
            sendBytes(ex, response.statusCode(), "application/json; charset=utf-8", response.body());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            send(ex, 500, "application/json", "{\"error\":\"Interrupted.\"}");
        } catch (IOException e) {
            System.err.println("Request to Claude failed: " + e.getMessage());
            send(ex, 502, "application/json", "{\"error\":\"Could not reach the Claude API. Check your internet connection.\"}");
        } catch (RuntimeException e) {
            System.err.println("Unexpected error: " + e);
            send(ex, 500, "application/json", "{\"error\":\"Unexpected server error.\"}");
        }
    }

    private static void handleStatic(HttpExchange ex) throws IOException {
        if (!"GET".equals(ex.getRequestMethod())) {
            send(ex, 405, "text/plain", "Method not allowed");
            return;
        }
        String path = ex.getRequestURI().getPath();
        if (path.equals("/")) {
            path = "/index.html";
        }
        Path file = webRoot.resolve(path.substring(1)).normalize();
        // Block paths such as /../api-key.txt from leaving the web folder.
        if (!file.startsWith(webRoot) || !Files.isRegularFile(file)) {
            send(ex, 404, "text/plain", "Not found");
            return;
        }
        String name = file.getFileName().toString();
        String ext = name.contains(".") ? name.substring(name.lastIndexOf('.') + 1).toLowerCase() : "";
        sendBytes(ex, 200, TYPES.getOrDefault(ext, "application/octet-stream"), Files.readAllBytes(file));
    }

    private static void send(HttpExchange ex, int status, String type, String text) throws IOException {
        sendBytes(ex, status, type, text.getBytes(StandardCharsets.UTF_8));
    }

    private static void sendBytes(HttpExchange ex, int status, String type, byte[] data) throws IOException {
        ex.getResponseHeaders().set("Content-Type", type);
        ex.getResponseHeaders().set("Cache-Control", "no-store");
        ex.sendResponseHeaders(status, data.length);
        try (OutputStream out = ex.getResponseBody()) {
            out.write(data);
        }
    }
}
