package com.dreamcatcher.dto.request;

import jakarta.validation.constraints.NotBlank;

/**
 * Request payload for exchanging a guest token for a fresh JWT.
 */
public record GuestTokenRequest(

        @NotBlank(message = "Guest token is required")
        String guestToken

) {
}
