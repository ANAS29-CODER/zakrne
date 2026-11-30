package com.anasouda.zakrne.platform;

import com.anasouda.zakrne.core.Geo;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

/** الموقع التقريبي من عنوان IP (طلب واحد بعد موافقة المستخدم، HTTPS، حجم محدود، بلا تحويلات). */
public final class LocationLookup {
    private LocationLookup() {}

    public static final String ENDPOINT = "https://free.freeipapi.com/api/v1/json/";

    public static Geo.Location detect() throws Exception {
        HttpClient client = HttpClient.newBuilder()
                .followRedirects(HttpClient.Redirect.NEVER)
                .connectTimeout(Duration.ofSeconds(8))
                .build();
        HttpRequest req = HttpRequest.newBuilder(URI.create(ENDPOINT))
                .timeout(Duration.ofSeconds(8))
                .header("User-Agent", "zakrne-jetbrains")
                .GET().build();
        HttpResponse<InputStream> res = client.send(req, HttpResponse.BodyHandlers.ofInputStream());
        if (res.statusCode() != 200) throw new IllegalStateException("HTTP " + res.statusCode());
        byte[] body;
        try (InputStream in = res.body()) {
            body = in.readNBytes(20_001);
        }
        if (body.length > 20_000) throw new IllegalStateException("استجابة كبيرة على غير المتوقع");
        JsonObject o = JsonParser.parseString(new String(body, StandardCharsets.UTF_8)).getAsJsonObject();
        return Geo.validate(num(o, "latitude"), num(o, "longitude"), str(o, "countryCode"), str(o, "cityName"),
                o.has("isProxy") && o.get("isProxy").isJsonPrimitive() && o.get("isProxy").getAsBoolean());
    }

    private static Double num(JsonObject o, String k) {
        JsonElement e = o.get(k);
        return e != null && e.isJsonPrimitive() && e.getAsJsonPrimitive().isNumber() ? e.getAsDouble() : null;
    }

    private static String str(JsonObject o, String k) {
        JsonElement e = o.get(k);
        return e != null && e.isJsonPrimitive() ? e.getAsString() : null;
    }
}
