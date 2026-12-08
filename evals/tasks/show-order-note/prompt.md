# Show customer notes on the orders page

The backend now sends an optional `note` on each order: free text the customer left at checkout, at most 200 characters. The mock API already sends it (see `ord_1002`).

Show the note in a new "Note" column of the orders table, and nothing when an order has no note. Treat a response with a longer note as invalid, like any other malformed response.
