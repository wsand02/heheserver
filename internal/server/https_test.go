package server

import (
	"crypto/x509"
	"sync"
	"testing"
	"time"
)

func TestEphemeralTLS(t *testing.T) {
	now := time.Now().Truncate(time.Second)
	urls := []string{"https://localhost:3400", "https://192.168.1.5:3400"}
	cfg, err := ephemeralTLS(urls, 24*time.Hour, func() time.Time { return now })
	if err != nil {
		t.Fatal(err)
	}
	first, err := cfg.GetCertificate(nil)
	if err != nil {
		t.Fatal(err)
	}
	leaf, err := x509.ParseCertificate(first.Certificate[0])
	if err != nil {
		t.Fatal(err)
	}
	if !leaf.NotAfter.Equal(now.Add(24 * time.Hour)) {
		t.Fatal(leaf.NotAfter)
	}
	for _, host := range []string{"localhost", "127.0.0.1", "::1", "192.168.1.5"} {
		if err := leaf.VerifyHostname(host); err != nil {
			t.Fatal(err)
		}
	}
	now = leaf.NotAfter.Add(-time.Second)
	if cert, err := cfg.GetCertificate(nil); err != nil || cert != first {
		t.Fatal("premature rotation", err)
	}
	now = leaf.NotAfter
	var wg sync.WaitGroup
	for range 10 {
		wg.Go(func() {
			cert, err := cfg.GetCertificate(nil)
			if err != nil || cert == first {
				t.Error("failed renewal", err)
			}
		})
	}
	wg.Wait()
}
