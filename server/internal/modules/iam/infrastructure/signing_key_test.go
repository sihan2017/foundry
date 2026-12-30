package infrastructure

import (
	"crypto/rand"
	"crypto/rsa"
	"crypto/x509"
	"encoding/pem"
	"strings"
	"testing"

	"github.com/zhoujian/go-react-admin/server/internal/shared/secretbox"
)

func TestParseSigningKey_EncryptedAndLegacyPlaintext(t *testing.T) {
	priv, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	plainPEM := string(pem.EncodeToMemory(&pem.Block{Type: "RSA PRIVATE KEY", Bytes: x509.MarshalPKCS1PrivateKey(priv)}))
	box := secretbox.New("iam-signing-key", "test-secret-32-bytes-00000000000")

	// Legacy plaintext PEM still parses cleanly.
	kPlain, err := parseSigningKey(signingKeyPO{ID: "k-plain", Algorithm: "RS256", PrivatePEM: plainPEM, IsActive: true}, box)
	if err != nil || kPlain.PrivateKey == nil {
		t.Fatalf("legacy plaintext parse failed: %v", err)
	}

	// Encrypted PEM (enc:v1:...) decrypts and parses cleanly.
	enc, err := box.Encrypt(plainPEM)
	if err != nil {
		t.Fatal(err)
	}
	stored := signingKeyEncPrefix + enc
	if !strings.HasPrefix(stored, "enc:v1:") {
		t.Fatalf("expected enc:v1: prefix, got %q", stored)
	}
	kEnc, err := parseSigningKey(signingKeyPO{ID: "k-enc", Algorithm: "RS256", PrivatePEM: stored, IsActive: true}, box)
	if err != nil || kEnc.PrivateKey == nil || kEnc.PrivatePEM != plainPEM {
		t.Fatalf("encrypted parse failed: %v", err)
	}
	if _, err := parseSigningKey(signingKeyPO{ID: "k-enc", Algorithm: "RS256", PrivatePEM: stored, IsActive: true}, nil); err == nil {
		t.Fatalf("expected error decrypting without secretbox")
	}
}
