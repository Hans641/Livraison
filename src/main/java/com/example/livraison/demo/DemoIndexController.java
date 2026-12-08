package com.example.livraison.demo;

import org.springframework.context.annotation.Profile;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

@Controller
@Profile("demo & angular-ui")
class DemoIndexController {
    @GetMapping(value = "/app/index.html", produces = "text/html;charset=UTF-8")
    ResponseEntity<String> index() throws IOException {
        var index = new ClassPathResource("static/app/index.html");
        if (!index.exists()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        String html = index.getContentAsString(StandardCharsets.UTF_8);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(html.replace("<head>", "<head><meta name=\"livraison-environment\" content=\"demo\">"));
    }
}
