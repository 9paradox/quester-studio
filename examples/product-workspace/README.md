# Product workspace

A short build-on-camera demo. The starter flow has four nodes: Start, a
product-name form, a product-search HTTP request, and an assertion for status
200. Extend it live with a product picker and a product-details request.

## Recording sequence

1. Open `flows/product-lookup.flow.json` and run it once with `phone` to show
   the request and passing status assertion.
2. In Forms, drag **Select product** onto the canvas after the search request.
   Set its node ID to `productPicker`, connect it after the search, and bind
   `products` to `{{nodes.searchProducts.body.products}}`.
3. In Collections → Products, drag **Get product details** onto the canvas.
   Set its node ID to `getProductDetails`, connect it after the picker, and
   leave its URL as `{{env.API_BASE}}/products/{{nodes.productPicker.productId}}`.
4. Add an assertion after the detail request. Check `status` equals `200` and
   `body.id` exists, then run the flow again.

The local environment points to DummyJSON. Running the flow needs network
access.

## Validate

From the repository root:

```sh
bunx --bun quester validate examples/product-workspace
```
