import json
import time
import os
import random
import requests
from datetime import datetime

BASE_URL = "https://www.zkh360.com"
TARGET_KEYWORDS = ["劳保手套", "防护手套", "防割手套", "安全手套"]
TARGET_COUNT = 200
OUTPUT_DIR = "data/raw"

USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0"
]

HEADERS = {
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
    'Origin': BASE_URL,
    'Referer': f'{BASE_URL}/',
    'User-Agent': random.choice(USER_AGENTS),
}

def get_random_delay():
    return random.uniform(2, 5)

def make_request(url, method='GET', data=None, headers=None):
    try:
        req_headers = HEADERS.copy()
        req_headers['User-Agent'] = random.choice(USER_AGENTS)
        if headers:
            req_headers.update(headers)
        
        if method == 'POST':
            response = requests.post(url, headers=req_headers, json=data, timeout=30)
        else:
            response = requests.get(url, headers=req_headers, params=data, timeout=30)
        
        response.raise_for_status()
        return response
    except Exception as e:
        print(f"  请求失败: {e}")
        return None

def search_products_api(keyword, page=1, page_size=20):
    api_urls = [
        f"{BASE_URL}/api/search/v2/products?q={keyword}&page={page}&size={page_size}",
        f"{BASE_URL}/api/search/products?keyword={keyword}&page={page}&pageSize={page_size}",
        f"{BASE_URL}/api/goods/search?keyword={keyword}&page={page}&pageSize={page_size}",
        f"https://search.zkh360.com/api/search/v1/products?q={keyword}&page={page}&size={page_size}",
        f"https://api.zkh360.com/search/v1/products?q={keyword}&page={page}&size={page_size}",
    ]
    
    for api_url in api_urls:
        response = make_request(api_url)
        if response:
            try:
                data = response.json()
                if data and ('data' in data or 'products' in data or 'goods' in data):
                    print(f"  ✅ API成功: {api_url}")
                    return data
            except:
                continue
        time.sleep(get_random_delay())
    
    print(f"  ❌ 所有API都失败")
    return None

def parse_search_results(data):
    products = []
    
    if isinstance(data, dict):
        items = data.get('data', {}).get('products', [])
        if not items:
            items = data.get('products', [])
        if not items:
            items = data.get('goods', [])
        if not items:
            items = data.get('result', [])
        if not items:
            items = data.get('list', [])
    elif isinstance(data, list):
        items = data
    else:
        return products
    
    for item in items:
        if not isinstance(item, dict):
            continue
        
        product = {
            'product_name': item.get('name', '') or item.get('productName', '') or item.get('goodsName', ''),
            'brand_name': item.get('brand', '') or item.get('brandName', ''),
            'price': float(item.get('price', 0) or item.get('originalPrice', 0) or 0),
            'product_url': item.get('url', '') or item.get('productUrl', ''),
            'category': '劳保手套',
            'supplier': '震坤行平台',
            'material': item.get('material', '') or item.get('spec', ''),
            'min_order': item.get('minOrder', '') or item.get('minQty', '') or '1副',
            'certifications': item.get('certification', '') or '',
            'images': item.get('image', []) if isinstance(item.get('image'), list) else [item.get('image', '')],
            'applicable_scenes': item.get('scene', '') or item.get('usage', '') or '',
        }
        
        if not product['product_url'] and item.get('id'):
            product['product_url'] = f"{BASE_URL}/product/{item['id']}"
        
        products.append(product)
    
    return products

def extract_product_detail(product):
    url = product.get('product_url', '')
    if not url:
        return product
    
    response = make_request(url)
    if response:
        html = response.text
        
        import re
        
        price_match = re.search(r'"price":\s*["\']?(\d+\.?\d*)["\']?', html)
        if price_match:
            product['price'] = float(price_match.group(1))
        
        material_match = re.search(r'"material":\s*["\']([^"\']+)["\']', html)
        if material_match:
            product['material'] = material_match.group(1)
        
        spec_match = re.search(r'"specification":\s*["\']([^"\']+)["\']', html)
        if spec_match:
            product['specification'] = spec_match.group(1)
        
        scene_match = re.search(r'"applicableScene":\s*["\']([^"\']+)["\']', html)
        if scene_match:
            product['applicable_scenes'] = scene_match.group(1)
        
        brand_match = re.search(r'"brandName":\s*["\']([^"\']+)["\']', html)
        if brand_match:
            product['brand_name'] = brand_match.group(1)
    
    return product

def save_data(products):
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    filename = f"{OUTPUT_DIR}/zkh_gloves_{timestamp}.json"
    
    data = {
        "timestamp": datetime.now().isoformat(),
        "total_count": len(products),
        "keywords": TARGET_KEYWORDS,
        "products": products
    }
    
    with open(filename, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    
    print(f"\n=== 数据已保存: {filename} ===")
    print(f"采集商品数量: {len(products)}")
    return filename

def run():
    print("=== 开始采集震坤行劳保手套数据 (API方式) ===")
    print(f"目标采集量: {TARGET_COUNT}")
    print(f"搜索关键词: {TARGET_KEYWORDS}")
    print("爬虫脚本独立运行，不修改MVP底层架构")
    
    products = []
    visited_urls = set()
    
    for keyword in TARGET_KEYWORDS:
        if len(products) >= TARGET_COUNT:
            break
        
        print(f"\n=== 搜索: {keyword} ===")
        
        page = 1
        while len(products) < TARGET_COUNT:
            print(f"  第{page}页...")
            
            data = search_products_api(keyword, page=page, page_size=20)
            if not data:
                break
            
            page_results = parse_search_results(data)
            print(f"  第{page}页找到 {len(page_results)} 个商品")
            
            if not page_results:
                break
            
            for product in page_results:
                if len(products) >= TARGET_COUNT:
                    break
                
                url = product.get('product_url', '')
                if url in visited_urls:
                    continue
                
                visited_urls.add(url)
                product = extract_product_detail(product)
                products.append(product)
                
                print(f"  [{len(products)}] {product.get('product_name', '')[:30]} - ¥{product.get('price', 0)}")
            
            page += 1
            time.sleep(get_random_delay())
    
    save_data(products)
    print("\n=== 采集完成 ===")

if __name__ == "__main__":
    run()
