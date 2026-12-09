/* ============================================================
   RIVERBEND ART — Original Painting Buy Panel
   Injected into the lightbox for priced available originals.
   Handles direct PayPal checkout for one-of-a-kind works.
   ============================================================ */

var OriginalBuy = (function () {
    'use strict';

    var currentPainting = null;
    var appliedDiscount = null; /* { code, percentOff, price } once a valid code is applied */

    function escapeHTML(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    /* Finds a DISCOUNT_CODES entry (if any) that could apply to this
       painting, so the "Have a discount code?" prompt only appears when
       it's actually possible to redeem one. */
    function findApplicableCode(painting) {
        if (typeof DISCOUNT_CODES === 'undefined') return null;
        for (var code in DISCOUNT_CODES) {
            if (!DISCOUNT_CODES.hasOwnProperty(code)) continue;
            var entry = DISCOUNT_CODES[code];
            if (!entry.appliesToSeries || entry.appliesToSeries === painting.series) {
                return code;
            }
        }
        return null;
    }

    function getCurrentPrice(painting) {
        return appliedDiscount ? appliedDiscount.price : painting.price;
    }

    function buildPanel(painting) {
        var framedNote = painting.framed ? ' &nbsp;&middot;&nbsp; Framed' : ' &nbsp;&middot;&nbsp; Unframed';
        var promoHTML = '';
        if (findApplicableCode(painting)) {
            promoHTML =
                '<div class="orig-panel__promo" id="origPromo">' +
                    '<button type="button" class="orig-panel__promo-toggle" id="origPromoToggle">Have a discount code?</button>' +
                    '<div class="orig-panel__promo-form" id="origPromoForm" hidden>' +
                        '<input type="text" class="orig-panel__promo-input" id="origPromoInput" placeholder="Enter code" autocomplete="off">' +
                        '<button type="button" class="orig-panel__promo-apply" id="origPromoApply">Apply</button>' +
                    '</div>' +
                    '<p class="orig-panel__promo-message" id="origPromoMessage"></p>' +
                '</div>';
        }
        return (
            '<div class="orig-panel" id="origPanel">' +
                '<div class="orig-panel__divider"></div>' +
                '<div class="orig-panel__label">Original Painting</div>' +
                '<div class="orig-panel__price-row">' +
                    '<span class="orig-panel__price-was" id="origPriceWas" hidden></span>' +
                    '<span class="orig-panel__price" id="origPrice">$' + painting.price.toFixed(2) + '</span>' +
                    '<span class="orig-panel__note">' + escapeHTML(painting.size) + framedNote + '</span>' +
                '</div>' +
                promoHTML +
                '<div id="origPaypalContainer" class="orig-panel__paypal-container"></div>' +
                '<p class="orig-panel__shipping-note">Free shipping &middot; Continental US</p>' +
            '</div>'
        );
    }

    function injectPanel(painting) {
        removePanel();
        currentPainting = painting;

        var info = document.querySelector('.lightbox__info');
        if (!info) return;

        var wrapper = document.createElement('div');
        wrapper.innerHTML = buildPanel(painting);
        info.appendChild(wrapper.firstChild);

        wirePromoForm(painting);
        loadAndRenderPayPal(painting);
    }

    function wirePromoForm(painting) {
        var toggle = document.getElementById('origPromoToggle');
        var form = document.getElementById('origPromoForm');
        var input = document.getElementById('origPromoInput');
        var apply = document.getElementById('origPromoApply');
        if (!toggle || !form || !input || !apply) return;

        toggle.addEventListener('click', function () {
            form.hidden = !form.hidden;
            if (!form.hidden) input.focus();
        });

        function attemptApply() {
            applyPromoCode(painting, input.value);
        }

        apply.addEventListener('click', attemptApply);
        input.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                attemptApply();
            }
        });
    }

    function applyPromoCode(painting, rawCode) {
        var message = document.getElementById('origPromoMessage');
        var code = String(rawCode || '').trim().toUpperCase();
        if (!code || typeof DISCOUNT_CODES === 'undefined' || !DISCOUNT_CODES[code]) {
            if (message) {
                message.textContent = 'That code isn\u2019t valid.';
                message.className = 'orig-panel__promo-message orig-panel__promo-message--error';
            }
            return;
        }

        var entry = DISCOUNT_CODES[code];
        if (entry.appliesToSeries && entry.appliesToSeries !== painting.series) {
            if (message) {
                message.textContent = 'That code isn\u2019t valid for this piece.';
                message.className = 'orig-panel__promo-message orig-panel__promo-message--error';
            }
            return;
        }

        var discountedPrice = painting.price * (1 - entry.percentOff / 100);
        appliedDiscount = { code: code, percentOff: entry.percentOff, price: discountedPrice };

        var priceEl = document.getElementById('origPrice');
        var wasEl = document.getElementById('origPriceWas');
        if (priceEl) priceEl.textContent = '$' + discountedPrice.toFixed(2);
        if (wasEl) {
            wasEl.textContent = '$' + painting.price.toFixed(2);
            wasEl.hidden = false;
        }
        if (message) {
            message.textContent = entry.percentOff + '% off applied \u2014 code ' + code + '.';
            message.className = 'orig-panel__promo-message orig-panel__promo-message--success';
        }

        var form = document.getElementById('origPromoForm');
        var toggle = document.getElementById('origPromoToggle');
        var input = document.getElementById('origPromoInput');
        if (input) input.disabled = true;
        var applyBtn = document.getElementById('origPromoApply');
        if (applyBtn) applyBtn.disabled = true;
        if (toggle) toggle.hidden = true;
        if (form) form.hidden = false;
    }

    function removePanel() {
        var existing = document.getElementById('origPanel');
        if (existing) existing.remove();
        currentPainting = null;
        appliedDiscount = null;
    }

    function loadAndRenderPayPal(painting) {
        /* Already loaded */
        if (typeof paypal !== 'undefined') {
            renderButton(painting);
            return;
        }

        /* SDK script is in the DOM but not yet executed — poll for it */
        if (document.querySelector('script[src*="paypal.com/sdk"]')) {
            var attempts = 0;
            var poll = setInterval(function () {
                attempts++;
                if (typeof paypal !== 'undefined') {
                    clearInterval(poll);
                    if (currentPainting) renderButton(currentPainting);
                } else if (attempts > 50) {
                    clearInterval(poll); /* give up after ~5s */
                }
            }, 100);
            return;
        }

        /* Need to load the SDK ourselves */
        if (typeof PAYPAL_CONFIG === 'undefined') return;

        var isSandbox = PAYPAL_CONFIG.PAYPAL_SANDBOX_MODE === true;
        var clientId = isSandbox ? PAYPAL_CONFIG.SANDBOX_CLIENT_ID : PAYPAL_CONFIG.CLIENT_ID;
        if (!clientId) return;

        var script = document.createElement('script');
        script.src = 'https://www.paypal.com/sdk/js?' +
            'client-id=' + encodeURIComponent(clientId) +
            '&currency=' + encodeURIComponent(PAYPAL_CONFIG.CURRENCY) +
            '&intent=' + encodeURIComponent(PAYPAL_CONFIG.INTENT);
        script.onload = function () {
            if (currentPainting) renderButton(currentPainting);
        };
        document.head.appendChild(script);
    }

    function renderButton(painting) {
        var container = document.getElementById('origPaypalContainer');
        if (!container || typeof paypal === 'undefined') return;

        paypal.Buttons({
            style: {
                layout: 'vertical',
                color:  'gold',
                shape:  'rect',
                label:  'buynow',
                height: 40
            },
            createOrder: function (data, actions) {
                var price = getCurrentPrice(painting);
                var description = 'Original Painting \u2014 ' + painting.title + ' \u2014 Riverbend Art';
                var customId = painting.id;
                if (appliedDiscount) {
                    description += ' (code ' + appliedDiscount.code + ', ' + appliedDiscount.percentOff + '% off)';
                    customId += '|promo:' + appliedDiscount.code;
                }
                return actions.order.create({
                    purchase_units: [{
                        description: description,
                        amount: {
                            currency_code: 'USD',
                            value: price.toFixed(2)
                        },
                        custom_id: customId
                    }]
                });
            },
            onApprove: function (data, actions) {
                return actions.order.capture().then(function (details) {
                    var buyerName = details.payer && details.payer.name
                        ? details.payer.name.given_name : 'there';
                    var price = getCurrentPrice(painting);

                    if (window.RiverbendAnalytics) {
                        window.RiverbendAnalytics.purchase(details.id, price, [{
                            artworkTitle:   painting.title,
                            artworkId:      painting.id,
                            printSize:      'original',
                            printSizeLabel: 'Original',
                            unitPrice:      price,
                            quantity:       1
                        }]);
                    }

                    showConfirmation(buyerName, painting.title);
                });
            },
            onError: function (err) {
                console.error('[Riverbend:OriginalBuy] PayPal error:', err);
            }
        }).render('#origPaypalContainer');
    }

    function showConfirmation(buyerName, title) {
        var panel = document.getElementById('origPanel');
        if (!panel) return;
        panel.innerHTML =
            '<div class="orig-panel__confirmation">' +
                '<p class="orig-panel__conf-title">Thank you, ' + escapeHTML(buyerName) + '!</p>' +
                '<p class="orig-panel__conf-text">Your purchase of <em>' + escapeHTML(title) + '</em> is confirmed. ' +
                    'We\u2019ll be in touch shortly about shipping.</p>' +
            '</div>';
    }

    function show(painting) { injectPanel(painting); }
    function hide() { removePanel(); }

    return { show: show, hide: hide };

})();
