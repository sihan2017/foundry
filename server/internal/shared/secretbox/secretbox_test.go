package secretbox

import (
	"strings"
	"testing"
)

func TestBoxRoundtripAndDomainSeparation(t *testing.T) {
	boxA := New("iam-signing-key", "test-secret-32-bytes-00000000000")
	boxB := New("foundry-agent-model-key", "test-secret-32-bytes-00000000000")
	boxWrong := New("iam-signing-key", "other-secret-32-bytes-0000000000")

	if got, err := boxA.Encrypt(""); err != nil || got != "" {
		t.Fatalf("empty encrypt = %q, %v", got, err)
	}
	if got, err := boxA.Decrypt("plaintext-legacy"); err != nil || got != "plaintext-legacy" {
		t.Fatalf("legacy decrypt = %q, %v", got, err)
	}

	enc, err := boxA.Encrypt("super-secret-value")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(enc, "v1:") {
		t.Fatalf("expected v1: prefix, got %q", enc)
	}
	dec, err := boxA.Decrypt(enc)
	if err != nil || dec != "super-secret-value" {
		t.Fatalf("decrypt = %q, %v", dec, err)
	}
	if _, err := boxB.Decrypt(enc); err == nil {
		t.Fatalf("expected domain separation failure")
	}
	if _, err := boxWrong.Decrypt(enc); err == nil {
		t.Fatalf("expected wrong secret failure")
	}
}
