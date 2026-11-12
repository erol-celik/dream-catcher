package com.dreamcatcher.controller;

import com.dreamcatcher.BaseWebIntegrationTest;
import com.dreamcatcher.dto.request.GuestRegistrationRequest;
import com.dreamcatcher.dto.request.GuestTokenRequest;
import com.dreamcatcher.enums.Platform;
import com.fasterxml.jackson.core.type.TypeReference;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * The guest session contract used by the web/mobile client (frontend/src/services/AuthSession.js).
 */
class GuestSessionIntegrationTest extends BaseWebIntegrationTest {

    private Map<String, Object> registerWebGuest() throws Exception {
        GuestRegistrationRequest request = new GuestRegistrationRequest(
                UUID.randomUUID().toString(), Platform.WEB, "1.0.0");

        MvcResult result = mockMvc.perform(post("/api/v1/users/guest")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.guestToken").isNotEmpty())
                .andReturn();

        return objectMapper.readValue(result.getResponse().getContentAsString(), new TypeReference<>() {});
    }

    @Test
    void registerGuest_FromWebClient_Returns201WithTokens() throws Exception {
        registerWebGuest();
    }

    @Test
    void registerGuest_WithLegacyClientPayload_Returns400() throws Exception {
        mockMvc.perform(post("/api/v1/users/guest")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"deviceInfo\":\"Desktop Web\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void issueGuestToken_WithKnownGuestToken_ReturnsUsableJwt() throws Exception {
        Map<String, Object> guest = registerWebGuest();

        MvcResult result = mockMvc.perform(post("/api/v1/auth/guest-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new GuestTokenRequest((String) guest.get("guestToken")))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.userId").value(guest.get("userId")))
                .andReturn();

        Map<String, Object> refreshed = objectMapper.readValue(
                result.getResponse().getContentAsString(), new TypeReference<>() {});

        mockMvc.perform(get("/api/v1/streaks").header("Authorization", "Bearer " + refreshed.get("token")))
                .andExpect(status().isOk());
    }

    @Test
    void issueGuestToken_WithUnknownGuestToken_Returns404() throws Exception {
        mockMvc.perform(post("/api/v1/auth/guest-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new GuestTokenRequest("does-not-exist"))))
                .andExpect(status().isNotFound());
    }

    @Test
    void issueGuestToken_WithBlankToken_Returns400() throws Exception {
        mockMvc.perform(post("/api/v1/auth/guest-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"guestToken\":\"\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void corsPreflight_FromCapacitorWebView_IsAllowed() throws Exception {
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options("/api/v1/sync")
                        .header("Origin", "https://localhost")
                        .header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers
                        .header().string("Access-Control-Allow-Origin", "https://localhost"));
    }
}
