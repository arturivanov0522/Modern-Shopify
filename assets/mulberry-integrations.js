let mulberryVariantRegistry = [];
let clickedVariant;
let globalVariant;
window.mb_gtm_is_disabled = true;

function generateWarrantyNestedInfoBar(mulberryDiv, modalInstance, variant) {
  const warrantyRow = document.createElement('warranty-details');
  warrantyRow.dataset.variantId = `${variant.id}`;
  mulberryDiv.appendChild(warrantyRow);
}

function generateWarrantyBar(mulberryDiv, modalInstance, variant, offers) {
  // Render warranty row inside mulberryDiv
  const warrantyRow = document.createElement('div');
  warrantyRow.className = 'warranty-row';
  warrantyRow.dataset.id = `${variant.id}`;
  
  // Left section
  const warrantyLeft = document.createElement('div');
  warrantyLeft.className = 'warranty-left';
  
  const protectionImg = document.createElement('img');
  protectionImg.src = 'https://mulberry-images.s3.amazonaws.com/branding/M-shield.svg';
  protectionImg.alt = 'Protection Icon';
  
  const protectionSpan = document.createElement('span');
  protectionSpan.className = 'warranty-protection';
  protectionSpan.textContent = `Protection Plans from $${offers[0].cost}`;
  
  warrantyLeft.appendChild(protectionImg);
  warrantyLeft.appendChild(protectionSpan);
  
  // Right section
  const warrantyRight = document.createElement('div');
  warrantyRight.className = 'warranty-right';
  
  const cartImg = document.createElement('img');
  cartImg.src = 'https://img.icons8.com/ios-glyphs/20/000000/shopping-cart.png';
  cartImg.alt = 'Cart Icon';
  
  const addLinkSpan = document.createElement('span');
  addLinkSpan.className = 'add-warranty-link';
  addLinkSpan.textContent = 'Add';
  
  warrantyRight.appendChild(cartImg);
  warrantyRight.appendChild(addLinkSpan);
  
  // Combine both sections into the row
  warrantyRow.appendChild(warrantyLeft);
  warrantyRow.appendChild(warrantyRight);
  
  // Append to container
  mulberryDiv.appendChild(warrantyRow);
  
  // Attach click listener to the Add link
  mulberryDiv.querySelector('.warranty-row').addEventListener('click', (ev) => {
    ev.preventDefault();
    const clickedVariant = ev.currentTarget.dataset.id;
    const matchedVariantObj = mulberryVariantRegistry.find(v => v.variantId == clickedVariant);
    globalVariant = matchedVariantObj.variant;
    modalInstance.open();
  });

}

document.addEventListener('mulberry-shopify:loaded', async function () {
  await removeAndSyncWarranties();

  if(window.location.pathname === '/cart') {
    onDrawerActive(true);
  }
});

document.addEventListener('DOMContentLoaded', function () {
  document.querySelector('.Link--cart').addEventListener('click', function () {
    onDrawerActive();
  });
});

async function onDrawerActive(reload = false) {
  mulberryVariantRegistry = [];
  document.querySelectorAll('.cart_drawer_offers').forEach(async (offerElem, index) => {
    const mulberryDiv = document.createElement('div');
    mulberryDiv.classList.add('mulberry-cart-inline');
    offerElem.innerHTML = '';
    offerElem.appendChild(mulberryDiv);
  
    try {
      const fullUrl = offerElem.dataset.url;
      const cleanUrl = fullUrl.split('?')[0];
      const baseUrl = `https://${window.location.hostname}`;
      
      const response = await mulberryShop.getProductData(`${baseUrl}/${cleanUrl}`);
      const product = response.product;
      let variant = product.variants.find((prd) => prd.id == offerElem.dataset.id);
      let cartItem = await fetch('/cart.json');
      cartItem = await cartItem.json();
      let theId = cartItem.items.find((item) => item?.properties?._variantId == offerElem.dataset.id)

      if(!variant) {
        variant = product;
      }

      mulberryVariantRegistry.push({
        variantId: variant.id,
        variant: variant,
        product: product,
      });

      // TODO: uncomment below B2B code to send the parameter to the server whenever
      // someone is purchasing items through B2B
      
      // if(
      //   (document.querySelector("#order-type") && document.querySelector("#order-type").value === "B2B") ||
      //   (window && window.isB2b === true)
      // ) {
      //   product.product_type = `${product.product_type}_B2B`;
      // }
      
      const offers = await mulberry.core.getWarrantyOffer({
        id: variant.id,
        title: product.title,
        price: variant.price,
        detail: product,
      });
  
      const modalInstance = await mulberry.modal.init({
        offers: offers,
        settings: mulberry.core.settings,
        onWarrantySelect: async (warranty) => {
          const result = await mulberryShop.getWarrantyVariant(warranty);

          const response = await fetch('/cart/add.js', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              id: result.shopify_variant_id,
              quantity: 1,
              properties: {
                _product: globalVariant.title,
                _product_price: globalVariant.price,
                _variantId: globalVariant.id,
                _warranty_duration_months: warranty.duration_months,
                _warranty_offer_id: warranty.warranty_offer_id,
                Product: `${product.title} - ${globalVariant.title}`,
              }
            }),
          });

          if(window.location.pathname === '/cart') {
            await removeAndSyncWarranties();
            await fetchCartSection();
          } else {
            await removeAndSyncWarranties();
            let cartSummary = await fetch('/cart.json');
            cartSummary = await cartSummary.json();
            if(cartSummary.items.length) {
              const body = JSON.stringify({
                id: cartSummary.items[0].key,
                quantity: cartSummary.items[0].quantity,
                sections: ['cart-drawer', 'cart-icon-bubble'],
                sections_url: window.location.pathname,
              });
              let sections = await fetch(`${routes.cart_change_url}`, { ...fetchConfig(), ...{ body } })
              sections = await sections.json();
              const parser = new DOMParser();
              const doc = parser.parseFromString(sections.sections['cart-drawer'], 'text/html');
              document.querySelector('.drawer.animate').innerHTML = doc.querySelector('.drawer').innerHTML;
              onDrawerActive();
            }
          }
        
          modalInstance.close();
        },
        onWarrantyDecline: async () => {
          modalInstance.close();
        },
      });

      if(!theId && modalInstance && offers && offers[0]) {
        generateWarrantyBar(mulberryDiv, modalInstance, variant, offers)
      } else {
        // generateWarrantyNestedInfoBar(mulberryDiv, modalInstance, variant)
        // await mulberryShop.cart.init();
        // mulberryShop.cart.render();
      }
    } catch (err) {
      console.error('Error processing Mulberry offer for cart item:', err);
    }
  });

  if(reload) {
    await fetchCartSection();
  }
}


document.addEventListener('mulberry-shopify:warranty-added', async function () {
  await removeAndSyncWarranties();
  
  if(window.location.pathname === '/cart') {
    await fetchCartSection();
  }

  // adjusting the cart sidebar total manually
  if(document.querySelector(".totals__subtotal-value") && window.location.pathname !== '/cart') {
    let cartSummary = await fetch('/cart.json');
    cartSummary = await cartSummary.json();

    if(cartSummary.items.length) {
      const body = JSON.stringify({
        id: cartSummary.items[0].key,
        quantity: cartSummary.items[0].quantity,
        sections: ['cart-drawer', 'cart-icon-bubble'],
        sections_url: window.location.pathname,
      });
      let sections = await fetch(`${routes.cart_change_url}`, { ...fetchConfig(), ...{ body } })
      sections = await sections.json();
      const parser = new DOMParser();
      const doc = parser.parseFromString(sections.sections['cart-drawer'], 'text/html');
      document.querySelector('.drawer.animate').innerHTML = doc.querySelector('.drawer').innerHTML
      setTimeout(() => {
        // A minor delay is needed in order to have the markup on the DOM
        onDrawerActive();
      }, 100)
    }
  }
});

async function removeAndSyncWarranties(reload = false) {
  let response = await fetch('/cart.js', {
    credentials: 'same-origin',
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest'
    }
  });

  let firstCart = await response.json();
  const originalItemCount = firstCart.item_count;

  // Filter items
  firstCart.items = firstCart.items.filter(
    item => item?.properties?._variantId !== 'sectional'
  );

  try {
    const newCart = await mulberryShop.removeDetachedWarranty(firstCart);
    const updatedCart = await mulberryShop.cart.syncQuantities(newCart);

  } catch (error) {
    console.error('Error during warranty removal and cart sync:', error);
  }
}

function fetchCartSection() {
  return fetch('/?sections=main-cart')
    .then(res => res.json())
    .then(data => {
      const newCartHTML = data['main-cart'];
      const cartContainer = document.querySelector('[data-section-type="cart"]');
      if (cartContainer) {
        cartContainer.innerHTML = newCartHTML;
        qtySelectors();
        onDrawerActive();
      }
    });
}