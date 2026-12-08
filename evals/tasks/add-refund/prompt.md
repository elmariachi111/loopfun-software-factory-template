# Refund shipped orders

Customer service needs to refund orders after they have shipped.

- A shipped order can be refunded. No other order can.
- Refunding sets its status to `refunded` and records when it happened (`refundedAt`). The amount paid stays on the order.
- A refunded order allows no further actions.
- The action is called `refund`. On the orders page, shipped orders get a "Refund" button next to the other actions, and the receipt shows that the order was refunded.
