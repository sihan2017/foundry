package audit

import (
	"context"
	"testing"

	"github.com/zhoujian/go-react-admin/server/internal/shared/events"
)

type spyBus struct {
	subscribed []string
}

func (b *spyBus) Publish(context.Context, events.Event) error { return nil }
func (b *spyBus) Subscribe(topic string, _ events.Handler) {
	b.subscribed = append(b.subscribed, topic)
}

func TestNewServiceDoesNotSubscribeToEventBus(t *testing.T) {
	bus := &spyBus{}
	_ = NewService(nil, bus)
	if len(bus.subscribed) != 0 {
		t.Fatalf("expected audit service not to subscribe to broadcast event bus, got %v", bus.subscribed)
	}
}
