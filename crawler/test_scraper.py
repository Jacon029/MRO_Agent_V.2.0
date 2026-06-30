import json
import time
import os
import random
from datetime import datetime
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from webdriver_manager.chrome import ChromeDriverManager
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.common.exceptions import TimeoutException, NoSuchElementException

BASE_URL = "https://www.zkh360.com"
TARGET_KEYWORDS = ["劳保手套"]
TARGET_COUNT = 5
OUTPUT_DIR = "data/raw"

USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
]

def get_random_delay():
    return random.uniform(2, 4)

def init_driver():
    options = Options()
    options.add_argument('--headless=new')
    options.add_argument('--disable-gpu')
    options.add_argument('--no-sandbox')
    options.add_argument('--disable-dev-shm-usage')
    options.add_argument(f'user-agent={random.choice(USER_AGENTS)}')
    options.add_argument('--window-size=1920,1080')
    options.add_argument('--disable-blink-features=AutomationControlled')
    options.add_experimental_option('excludeSwitches', ['enable-automation'])
    options.add_experimental_option('useAutomationExtension', False)
    
    from webdriver_manager.core.driver_cache import DriverCacheManager
    from pathlib import Path
    
    cache_dir = Path(os.path.dirname(__file__)) / ".wdm"
    cache_dir.mkdir(parents=True, exist_ok=True)
    cache_manager = DriverCacheManager(root_dir=str(cache_dir))
    
    driver_path = ChromeDriverManager(cache_manager=cache_manager).install()
    service = Service(driver_path)
    driver = webdriver.Chrome(service=service, options=options)
    driver.execute_script("Object.defineProperty(navigator, 'webdriver', {get: () => undefined})")
    return driver

def search_products(driver, keyword):
    try:
        url = f"{BASE_URL}/search?keyword={keyword}"
        driver.get(url)
        time.sleep(get_random_delay())
        
        WebDriverWait(driver, 30).until(
            EC.presence_of_element_located((By.CLASS_NAME, "search-box"))
        )
        time.sleep(get_random_delay())
        
        product_links = []
        
        try:
            items = driver.find_elements(By.CSS_SELECTOR, ".product-item, .goods-item, .item-box, .list-item")
            print(f"  找到 {len(items)} 个元素")
            
            for item in items:
                try:
                    link = item.find_element(By.TAG_NAME, "a").get_attribute("href")
                    if link:
                        if not link.startswith('http'):
                            if link.startswith('/'):
                                link = BASE_URL + link
                            else:
                                link = BASE_URL + '/' + link
                        if "product" in link.lower() or "item" in link.lower():
                            product_links.append(link)
                            print(f"    找到链接: {link[:50]}...")
                except NoSuchElementException:
                    continue
        
        except Exception as e:
            print(f"  提取链接异常: {e}")
        
        print(f"  搜索到 {len(product_links)} 个商品链接")
        return product_links[:20]
    
    except Exception as e:
        print(f"  搜索异常: {e}")
        return []

def extract_product_detail(driver, url):
    try:
        driver.get(url)
        time.sleep(get_random_delay())
        
        WebDriverWait(driver, 30).until(
            EC.presence_of_element_located((By.CSS_SELECTOR, "h1, .product-name, .goods-name"))
        )
        time.sleep(get_random_delay())
        
        product = {"product_url": url, "category": "劳保手套", "supplier": "震坤行平台"}
        
        try:
            name_element = driver.find_element(By.CSS_SELECTOR, "h1, .product-name, .goods-name")
            product["product_name"] = name_element.text.strip()
        except NoSuchElementException:
            product["product_name"] = ""
        
        try:
            brand_element = driver.find_element(By.CSS_SELECTOR, ".brand-name, .product-brand, .brand")
            product["brand_name"] = brand_element.text.strip()
        except NoSuchElementException:
            product["brand_name"] = ""
        
        try:
            price_element = driver.find_element(By.CSS_SELECTOR, ".price-value, .product-price, .goods-price, .price")
            price_text = price_element.text.strip()
            price_num = ''.join(filter(str.isdigit, price_text))
            product["price"] = float(price_num) if price_num else 0
        except NoSuchElementException:
            product["price"] = 0
        
        try:
            material_element = driver.find_element(By.CSS_SELECTOR, ".material, .product-material")
            product["material"] = material_element.text.strip()
        except NoSuchElementException:
            product["material"] = ""
        
        try:
            cert_element = driver.find_element(By.CSS_SELECTOR, ".certification, .cert-info")
            product["certifications"] = cert_element.text.strip()
        except NoSuchElementException:
            product["certifications"] = ""
        
        try:
            image_elements = driver.find_elements(By.CSS_SELECTOR, ".product-image img, .goods-image img")
            product["images"] = [img.get_attribute("src") for img in image_elements[:3]]
        except NoSuchElementException:
            product["images"] = []
        
        try:
            scene_element = driver.find_element(By.CSS_SELECTOR, ".scene, .applicable-scene")
            product["applicable_scenes"] = scene_element.text.strip()
        except NoSuchElementException:
            product["applicable_scenes"] = ""
        
        if "min_order" not in product:
            product["min_order"] = "1副"
        
        return product
    
    except Exception as e:
        print(f"  提取详情异常: {e}")
        return None

def save_data(products):
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    filename = f"{OUTPUT_DIR}/zkh_gloves_test_{timestamp}.json"
    
    data = {
        "timestamp": datetime.now().isoformat(),
        "total_count": len(products),
        "keywords": TARGET_KEYWORDS,
        "products": products
    }
    
    with open(filename, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    
    print(f"\n=== 测试数据已保存: {filename} ===")
    print(f"采集商品数量: {len(products)}")
    return filename

def run():
    print("=== 测试采集震坤行劳保手套数据 ===")
    print(f"目标采集量: {TARGET_COUNT}")
    print(f"搜索关键词: {TARGET_KEYWORDS}")
    
    driver = init_driver()
    products = []
    visited_urls = set()
    
    try:
        for keyword in TARGET_KEYWORDS:
            if len(products) >= TARGET_COUNT:
                break
            
            print(f"\n=== 搜索: {keyword} ===")
            links = search_products(driver, keyword)
            
            for link in links:
                if len(products) >= TARGET_COUNT:
                    break
                
                if link in visited_urls:
                    continue
                
                visited_urls.add(link)
                
                print(f"\n[{len(products) + 1}] 采集: {link}")
                product = extract_product_detail(driver, link)
                
                if product:
                    products.append(product)
                    print(f"成功: {product.get('product_name', '')}")
                    print(f"  品牌: {product.get('brand_name', '')}")
                    print(f"  价格: {product.get('price', 0)}元")
                    print(f"  材质: {product.get('material', '')}")
                else:
                    print("失败: 无法提取详情")
                
                time.sleep(get_random_delay())
            
            if len(products) >= TARGET_COUNT:
                break
    
    finally:
        driver.quit()
    
    save_data(products)
    print("\n=== 测试完成 ===")

if __name__ == "__main__":
    run()
