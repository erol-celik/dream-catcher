package com.dreamcatcher.controller;

import com.dreamcatcher.dto.request.AuthLinkRequest;
import com.dreamcatcher.dto.request.GuestTokenRequest;
import com.dreamcatcher.dto.response.AuthResponse;
import com.dreamcatcher.service.AuthService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    /**
     * Authenticates via an OAuth provider, locating the existing anonymous user
     * using the local guest token, merging the account data, and returning a valid JWT.
     */
    @PostMapping("/link-guest")
    public ResponseEntity<AuthResponse> linkGuestAccount(@Valid @RequestBody AuthLinkRequest request) {
        AuthResponse response = authService.linkGuestAccount(request);
        return ResponseEntity.ok(response);
    }

    /**
     * Exchanges a guest token for a fresh JWT, e.g. after the previous one expired.
     * POST /api/v1/auth/guest-token
     *
     * Returns 404 if no user owns the guest token.
     */
    @PostMapping("/guest-token")
    public ResponseEntity<AuthResponse> issueGuestToken(@Valid @RequestBody GuestTokenRequest request) {
        return ResponseEntity.ok(authService.issueTokenForGuest(request.guestToken()));
    }
    
}
