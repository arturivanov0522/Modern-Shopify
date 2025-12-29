class UpsellProducts extends HTMLElement {
  constructor() {
    super();
    this.selectBtns = this.querySelectorAll("[data-select-option]");
    this.singleVariantBtns = this.querySelectorAll(
      "[data-upsell-single-variant]"
    );
    this.cart = this.closest("cart-drawer");
    this.product = null;
    this.isClicked = false;
    this.content = document.getElementById("quick-view-content");
    this.modal = document.getElementById("quick-view-modal");

    this.init();
  }

  init() {
    this.selectBtns.forEach((button) => {
      button.addEventListener("click", (e) => {
        console.log("selectBtns", e);
        e.preventDefault();
        const actionsEl = e.currentTarget.closest(".pdp-upsell__actions");

        // Check if already selected - if so, deselect
        if (actionsEl.classList.contains("selected")) {
          const pHandle = button.getAttribute("data-product-id");
          this.deselectUpsell(pHandle, actionsEl);
          return;
        }

        actionsEl.classList.add("active");
        // Use shared utility method for opening quick view
        
      });
    });

    this.singleVariantBtns.forEach((button) => {
      button.addEventListener("click", (e) => {
        e.preventDefault();
        const actionsEl = e.currentTarget.closest(".pdp-upsell__actions");
        const form = e.currentTarget.closest(".upsell-single-product-form");

        // Check if already selected - if so, deselect
        if (actionsEl.classList.contains("selected")) {
          const variantId = form.querySelector('[name="variant_id"]').value;
          this.deselectUpsellByVariantId(variantId, actionsEl);
          return;
        }

        actionsEl.classList.add("active");

        this.submitForm(form, button);
      });
    });

    
  }

  /**
   * Deselect an upsell product by handle (for multi-variant products)
   */
  deselectUpsell(productHandle, actionsEl) {
    const mainPF = document.querySelector(
      'product-form[data-accept-upsell="true"]'
    );

    // Get the stored variant ID from when the product was selected
    const variantId = actionsEl.dataset.selectedVariantId;

    // Remove the selected class and stored variant ID
    actionsEl.classList.remove("selected");
    actionsEl.classList.remove("active");
    delete actionsEl.dataset.selectedVariantId;

    // Dispatch event to notify product-form to remove this upsell
    if (mainPF && variantId) {
      mainPF.dispatchEvent(
        new CustomEvent("upsell:deselect", {
          detail: {variantId},
          bubbles: true,
        })
      );
    }
  }

  /**
   * Deselect an upsell product by variant ID (for single-variant products)
   */
  deselectUpsellByVariantId(variantId, actionsEl) {
    const mainPF = document.querySelector(
      'product-form[data-accept-upsell="true"]'
    );

    // Remove the selected class
    actionsEl.classList.remove("selected");
    actionsEl.classList.remove("active");

    // Dispatch event to notify product-form to remove this upsell
    if (mainPF) {
      mainPF.dispatchEvent(
        new CustomEvent("upsell:deselect", {
          detail: {variantId},
          bubbles: true,
        })
      );
    }
  }

  

  submitForm(form, button, overridePrice = null, overrideShipDateEnd = null) {
    if (!form) return;

    const formData = new FormData();

    const crosssellId = Number(form.querySelector('[name="variant_id"]').value);
    const crosssellQty = Number(
      form.querySelector('[name="quantity"]').value || 1
    );

    formData.append("items[0][id]", crosssellId);
    formData.append("items[0][quantity]", crosssellQty);

    // Get ship_date_end from the promise date input
    let shipDateEnd = 0;
    let promiseDate = "";

    // Line item properties
    const lineItemProps = form.querySelector("#atc-line-item-props");
    if (lineItemProps) {
      const propertyInputs = lineItemProps.querySelectorAll(
        'input[name^="properties["]'
      );
      propertyInputs.forEach((input) => {
        const m = input.name.match(/properties\[(.*?)\]/);
        const propertyName = m && m[1] ? m[1] : null;
        if (propertyName && input.value && input.value.trim() !== "") {
          formData.append(`items[0][properties][${propertyName}]`, input.value);

          // Capture ship_date_end and promise_date for synchronization
          if (propertyName === "Shipping Time") {
            promiseDate = input.value;
            shipDateEnd = parseInt(input.dataset.shipDateEnd) || 0;
          }
        }
      });
    }

    // Use override ship date end if provided (from quick view)
    if (overrideShipDateEnd !== null) {
      shipDateEnd = overrideShipDateEnd;
    }

    // Tag as upsell
    formData.append(
      "items[0][properties][Bundled With]",
      this.dataset.baseProduct
    );
    formData.append(
      "items[0][properties][_grouped_id]",
      this.dataset.baseProduct
    );
    formData.append("items[0][properties][_type]", "bundle");

    // Add timestamp to upsell product (in seconds)
    const timestamp = localStorage.getItem('bundle_ts');
    formData.append("items[0][properties][_ts]", timestamp);

    // Get the upsell product price
    let upsellPrice = 0;

    if (overridePrice !== null) {
      // Use override price (from quick view variant)
      upsellPrice = overridePrice;
    } else {
      // Try to get price from the upsell card (for single-variant products)
      const upsellProduct = form.closest(".pdp-upsell__product");
      if (upsellProduct) {
        const priceSpan = upsellProduct.querySelector(
          ".pdp-upsell__product-bottom span"
        );
        if (priceSpan) {
          // Parse price from text like "+$99.00"
          const priceText = priceSpan.textContent
            .replace(/[^0-9.,]/g, "")
            .replace(",", "");
          upsellPrice = parseFloat(priceText) * 100 || 0; // Convert to cents
        }
      }

      // Fallback: try to get price from quick view modal
      if (upsellPrice === 0) {
        const qvPriceEl = document.querySelector(
          "#quick-view-content [data-qv-product-price]"
        );
        if (qvPriceEl) {
          const priceText = qvPriceEl.textContent
            .replace(/[^0-9.,]/g, "")
            .replace(",", "");
          upsellPrice = parseFloat(priceText) * 100 || 0;
        }
      }
    }

    const mainPF = document.querySelector(
      'product-form[data-accept-upsell="true"]'
    );
    if (mainPF) {
      mainPF.dispatchEvent(
        new CustomEvent("upsell:formdata", {
          detail: {
            formData,
            timestamp,
            price: upsellPrice,
            variantId: crosssellId,
            shipDateEnd: shipDateEnd,
            promiseDate: promiseDate,
          },
          bubbles: true,
        })
      );
    }

    const activeEl = this.querySelector(".pdp-upsell__actions.active");
    if (activeEl) {
      activeEl.classList.add("selected");
      activeEl.classList.remove("active");
      // Store the variant ID, price, and ship date for deselection
      activeEl.dataset.selectedVariantId = crosssellId;
      activeEl.dataset.selectedPrice = upsellPrice;
      activeEl.dataset.selectedShipDateEnd = shipDateEnd;
    }
  }
}

customElements.define("upsell-products", UpsellProducts);

document.addEventListener("DOMContentLoaded", function () {
  var sliderEl = document.getElementById("upsell-products-slider");
  if (!sliderEl) return;

  var productCount = parseInt(sliderEl.getAttribute("data-count"), 10) || 0;
  var isDesktop = window.matchMedia("(min-width: 1024px)").matches;

  if ((isDesktop && productCount > 3) || (!isDesktop && productCount > 2)) {
    var $slider = $(sliderEl);

    $slider.slick({
      slidesToShow: 3,
      slidesToScroll: 1,
      infinite: false,
      speed: 300,
      arrows: true,
      prevArrow: `<div class="pdp-upsell__arrow pdp-upsell__arrow-prev">${prevArrow}</div>`,
      nextArrow: `<div class="pdp-upsell__arrow pdp-upsell__arrow-next">${nextArrow}</div>`,
      dots: false,
      responsive: [
        {breakpoint: 1024, settings: {slidesToShow: 2, arrows: false}},
      ],
    });
  }
});
