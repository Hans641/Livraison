package com.example.livraison.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class ClientRequest {

    @NotBlank(message = "le nom est obligatoire")
    @Size(max = 255, message = "255 caractères au maximum")
    private String nom;

    @NotBlank(message = "le telephone est obligatoire")
    @Size(max = 255, message = "255 caractères au maximum")
    private String telephone;

    @Email(message = "email invalide")
    @Size(max = 255, message = "255 caractères au maximum")
    private String email;

    @Size(max = 255, message = "255 caractères au maximum")
    private String adresseParDefaut;
}
